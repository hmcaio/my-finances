package com.chm.myfinances.application.investmentreport;

import com.chm.myfinances.application.investmentproduct.InvestmentProductNotFoundException;
import com.chm.myfinances.domain.investmentholding.InvestmentHolding;
import com.chm.myfinances.domain.investmentholding.InvestmentHoldingRepository;
import com.chm.myfinances.domain.investmentopeningposition.InvestmentOpeningPosition;
import com.chm.myfinances.domain.investmentopeningposition.InvestmentOpeningPositionRepository;
import com.chm.myfinances.domain.investmentproduct.InvestmentProduct;
import com.chm.myfinances.domain.investmentproduct.InvestmentProductRepository;
import com.chm.myfinances.domain.investmentsnapshot.InvestmentSnapshot;
import com.chm.myfinances.domain.investmentsnapshot.InvestmentSnapshotRepository;
import com.chm.myfinances.domain.transfer.TradeSide;
import com.chm.myfinances.domain.transfer.TransferTradeLine;
import com.chm.myfinances.domain.transfer.TransferTradeLineRepository;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;

/**
 * The monthly per-product value series (F009 spec, PRD S6.6, rewired onto holdings by F022/ADR
 * 0020): for each product and each month in the range, the value, the month's contributions and the
 * running units - see {@link SeriesPoint}. A product's value at a point is the sum of its holdings'
 * own latest snapshots as of that point (a product can be held at more than one account, each with
 * independent snapshot history). The point in time of a month is its last day, except the current
 * month, which is evaluated at today; months after the current one are not included. Direction of a
 * line is its own {@code side} (F027, ADR 0024, superseding the old "a transfer into a holding
 * account is a buy" derivation): BUY adds to contributed/units, SELL subtracts. Computed on read
 * from raw data; nothing is derived from quantity or price. An opening position (F038, ADR 0033)
 * counts like a BUY line dated its as-of date. The holdings, trade lines, opening positions and
 * snapshots are each read once, whatever the number of products and holdings (issue #362).
 */
@Service
public class InvestmentValueSeriesQuery {

  /** Upper bound on the requested range, so one request can't fan out over decades of months. */
  static final int MAX_MONTHS = 120;

  private static final int TOTAL_DEFAULT_MONTHS = 6;

  private final InvestmentProductRepository productRepository;
  private final InvestmentHoldingRepository holdingRepository;
  private final InvestmentSnapshotRepository snapshotRepository;
  private final TransferTradeLineRepository tradeLineRepository;
  private final InvestmentOpeningPositionRepository openingPositionRepository;
  private final Clock clock;

  public InvestmentValueSeriesQuery(
      InvestmentProductRepository productRepository,
      InvestmentHoldingRepository holdingRepository,
      InvestmentSnapshotRepository snapshotRepository,
      TransferTradeLineRepository tradeLineRepository,
      InvestmentOpeningPositionRepository openingPositionRepository,
      Clock clock) {
    this.productRepository = productRepository;
    this.holdingRepository = holdingRepository;
    this.snapshotRepository = snapshotRepository;
    this.tradeLineRepository = tradeLineRepository;
    this.openingPositionRepository = openingPositionRepository;
    this.clock = clock;
  }

  /**
   * One series per product, or just {@code productId}'s when given (404 if unknown), each with a
   * point per month from {@code from} to {@code to} inclusive (clamped to the current month).
   */
  public List<ProductSeries> series(YearMonth from, YearMonth to, UUID productId) {
    requireValidRange(from, to);
    if (productId == null) {
      return seriesOf(productsByName(), historyOfAll(), from, to);
    }
    InvestmentProduct product =
        productRepository
            .findById(productId)
            .orElseThrow(() -> new InvestmentProductNotFoundException(productId));
    History history =
        history(
            holdingRepository.findByProductId(productId),
            tradeLineRepository.findByProductId(productId));
    return seriesOf(List.of(product), history, from, to);
  }

  /**
   * {@link #series} of every product summed per month (F046, ADR 0038). A {@code null} {@code to}
   * is the current month and a {@code null} {@code from} five months before {@code to}; the range
   * rule is {@link #series}'s.
   */
  public List<TotalSeriesPoint> total(YearMonth from, YearMonth to) {
    YearMonth current = YearMonth.now(clock);
    YearMonth effectiveTo = to != null ? to : current;
    YearMonth effectiveFrom =
        from != null ? from : effectiveTo.minusMonths(TOTAL_DEFAULT_MONTHS - 1);
    requireValidRange(effectiveFrom, effectiveTo);
    History history = historyOfAll();
    List<ProductSeries> series = seriesOf(productsByName(), history, effectiveFrom, effectiveTo);
    YearMonth last = effectiveTo.isAfter(current) ? current : effectiveTo;

    BigDecimal contributedToDate =
        contributedBefore(history.lines(), history.positions(), effectiveFrom.atDay(1));
    List<TotalSeriesPoint> total = new ArrayList<>();
    for (YearMonth month = effectiveFrom; !month.isAfter(last); month = month.plusMonths(1)) {
      int index = total.size();
      List<SeriesPoint> ofMonth = series.stream().map(s -> s.points().get(index)).toList();
      BigDecimal value =
          ofMonth.stream()
              .map(SeriesPoint::value)
              .filter(Objects::nonNull)
              .reduce(BigDecimal::add)
              .orElse(null);
      BigDecimal contributed =
          ofMonth.stream().map(SeriesPoint::contributed).reduce(BigDecimal.ZERO, BigDecimal::add);
      contributedToDate = contributedToDate.add(contributed);
      total.add(new TotalSeriesPoint(month, value, contributed, contributedToDate));
    }
    return List.copyOf(total);
  }

  /** Buys minus sells plus opening-position costs dated before {@code date}. */
  private static BigDecimal contributedBefore(
      List<TransferTradeLine> lines, List<InvestmentOpeningPosition> positions, LocalDate date) {
    BigDecimal total = BigDecimal.ZERO;
    for (TransferTradeLine line : lines) {
      if (line.date().isBefore(date)) {
        BigDecimal amount = line.quantity().multiply(line.unitPrice());
        total = line.side() == TradeSide.BUY ? total.add(amount) : total.subtract(amount);
      }
    }
    for (InvestmentOpeningPosition position : positions) {
      if (position.getAsOfDate().isBefore(date)) {
        total = total.add(position.amountContributed());
      }
    }
    return total;
  }

  /**
   * The range rule of {@link #series}, reusable by a caller that may not reach it (F039's goal
   * history with nothing allocated still rejects a reversed or over-long range): 400 {@link
   * InvalidValueSeriesRangeException} when {@code from} is after {@code to} or the range spans
   * {@value #MAX_MONTHS} months or more.
   */
  public static void requireValidRange(YearMonth from, YearMonth to) {
    if (from.isAfter(to)) {
      throw new InvalidValueSeriesRangeException("from must not be after to");
    }
    if (from.until(to, ChronoUnit.MONTHS) >= MAX_MONTHS) {
      throw new InvalidValueSeriesRangeException("range must not exceed " + MAX_MONTHS + " months");
    }
  }

  private List<InvestmentProduct> productsByName() {
    return productRepository.findAll().stream()
        .sorted(
            Comparator.comparing(InvestmentProduct::getName)
                .thenComparing(InvestmentProduct::getId))
        .toList();
  }

  private History historyOfAll() {
    return history(holdingRepository.findAll(), tradeLineRepository.findAll());
  }

  /** {@code holdings} and {@code lines} with the holdings' opening positions and snapshots. */
  private History history(List<InvestmentHolding> holdings, List<TransferTradeLine> lines) {
    List<UUID> holdingIds = holdings.stream().map(InvestmentHolding::getId).toList();
    return new History(
        holdings,
        lines,
        openingPositionRepository.findByHoldingIds(holdingIds),
        snapshotRepository.findByHoldingIds(holdingIds));
  }

  private List<ProductSeries> seriesOf(
      List<InvestmentProduct> products, History history, YearMonth from, YearMonth to) {
    Map<UUID, List<InvestmentHolding>> holdings =
        history.holdings().stream().collect(Collectors.groupingBy(InvestmentHolding::getProductId));
    Map<UUID, List<TransferTradeLine>> lines =
        history.lines().stream().collect(Collectors.groupingBy(TransferTradeLine::productId));
    Map<UUID, List<InvestmentOpeningPosition>> positions =
        history.positions().stream()
            .collect(Collectors.groupingBy(InvestmentOpeningPosition::getHoldingId));
    // Grouping keeps the read's order, so each holding's snapshots stay most recent first.
    Map<UUID, List<InvestmentSnapshot>> snapshots =
        history.snapshots().stream()
            .collect(Collectors.groupingBy(InvestmentSnapshot::getHoldingId));

    LocalDate today = LocalDate.now(clock);
    YearMonth last = to.isAfter(YearMonth.from(today)) ? YearMonth.from(today) : to;
    return products.stream()
        .map(
            product -> {
              List<InvestmentHolding> ofProduct = holdings.getOrDefault(product.getId(), List.of());
              return seriesOf(
                  product,
                  new ProductHistory(
                      ofProduct.stream()
                          .map(h -> snapshots.getOrDefault(h.getId(), List.of()))
                          .toList(),
                      lines.getOrDefault(product.getId(), List.of()),
                      ofProduct.stream()
                          .flatMap(h -> positions.getOrDefault(h.getId(), List.of()).stream())
                          .toList()),
                  from,
                  last,
                  today);
            })
        .toList();
  }

  private static ProductSeries seriesOf(
      InvestmentProduct product,
      ProductHistory history,
      YearMonth from,
      YearMonth last,
      LocalDate today) {
    List<TransferTradeLine> lines = history.lines();
    List<InvestmentOpeningPosition> positions = history.positions();

    BigDecimal contributedToDate = contributedBefore(lines, positions, from.atDay(1));
    List<SeriesPoint> points = new ArrayList<>();
    for (YearMonth month = from; !month.isAfter(last); month = month.plusMonths(1)) {
      LocalDate monthStart = month.atDay(1);
      LocalDate point = month.atEndOfMonth().isAfter(today) ? today : month.atEndOfMonth();

      BigDecimal value = null;
      for (List<InvestmentSnapshot> holdingSnapshots : history.snapshotsByHolding()) {
        BigDecimal holdingValue =
            holdingSnapshots.stream() // most recent first
                .filter(s -> !s.getDate().isAfter(point))
                .findFirst()
                .map(InvestmentSnapshot::getBalance)
                .orElse(null);
        if (holdingValue != null) {
          value = (value == null ? BigDecimal.ZERO : value).add(holdingValue);
        }
      }

      BigDecimal contributed = BigDecimal.ZERO;
      BigDecimal units = BigDecimal.ZERO;
      for (TransferTradeLine line : lines) {
        if (line.date().isAfter(point)) {
          continue;
        }
        boolean buy = line.side() == TradeSide.BUY;
        BigDecimal total = line.quantity().multiply(line.unitPrice());
        if (!line.date().isBefore(monthStart)) {
          contributed = buy ? contributed.add(total) : contributed.subtract(total);
        }
        units = buy ? units.add(line.quantity()) : units.subtract(line.quantity());
      }
      // F038 (ADR 0033): a position counts for units from its as-of month on, and its cost lands in
      // contributed for its as-of month only, so the monthly figures keep summing to the total.
      for (InvestmentOpeningPosition position : positions) {
        if (position.getAsOfDate().isAfter(point)) {
          continue;
        }
        if (!position.getAsOfDate().isBefore(monthStart)) {
          contributed = contributed.add(position.amountContributed());
        }
        units = units.add(position.getQuantity());
      }
      boolean hasUnits = !lines.isEmpty() || !positions.isEmpty();
      contributedToDate = contributedToDate.add(contributed);
      points.add(
          new SeriesPoint(month, value, contributed, contributedToDate, hasUnits ? units : null));
    }
    return new ProductSeries(product.getId(), List.copyOf(points));
  }

  /** What the series are computed from, as read. */
  private record History(
      List<InvestmentHolding> holdings,
      List<TransferTradeLine> lines,
      List<InvestmentOpeningPosition> positions,
      List<InvestmentSnapshot> snapshots) {}

  /** One product's part of a {@link History}. */
  private record ProductHistory(
      List<List<InvestmentSnapshot>> snapshotsByHolding,
      List<TransferTradeLine> lines,
      List<InvestmentOpeningPosition> positions) {}
}
