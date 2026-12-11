package com.chm.myfinances.application.investmentreport;

import com.chm.myfinances.application.allocationplan.AllocationPlanService;
import com.chm.myfinances.application.investmentproduct.InvestmentProductStatus;
import com.chm.myfinances.application.investmentsnapshot.InvestmentSnapshotFreshnessQuery;
import com.chm.myfinances.application.investmentsnapshot.LatestInvestmentSnapshotQuery;
import com.chm.myfinances.domain.investmentholding.InvestmentHolding;
import com.chm.myfinances.domain.investmentholding.InvestmentHoldingRepository;
import com.chm.myfinances.domain.investmentopeningposition.InvestmentOpeningPosition;
import com.chm.myfinances.domain.investmentopeningposition.InvestmentOpeningPositionRepository;
import com.chm.myfinances.domain.investmentproduct.InvestmentProduct;
import com.chm.myfinances.domain.investmentproduct.InvestmentProductRepository;
import com.chm.myfinances.domain.investmentsnapshot.InvestmentSnapshot;
import com.chm.myfinances.domain.investmentsubcategory.InvestmentSubcategory;
import com.chm.myfinances.domain.investmentsubcategory.InvestmentSubcategoryRepository;
import com.chm.myfinances.domain.transfer.TradeSide;
import com.chm.myfinances.domain.transfer.TransferTradeLine;
import com.chm.myfinances.domain.transfer.TransferTradeLineRepository;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;

/**
 * The FII portfolio summary (F026 spec, ADR 0023): for every {@code InvestmentProduct} classified
 * under the "REITs (FIIs)" sub-category, {@code cotasHeld}/{@code amountContributed} are computed
 * on read the same way {@code InvestmentValueSeriesQuery.seriesOf} already derives {@code units}/
 * {@code contributed} - reusing {@code TransferTradeLineRepository}'s lines (F027, ADR 0024) and
 * each line's own quantity/total, signed by its {@code side} (BUY adds, SELL subtracts) - but as a
 * running total over all trades to date, not bucketed by month. An opening position (F038, ADR
 * 0033) is added like a BUY line dated its {@code asOfDate}. {@code currentValue}/ {@code
 * needsSnapshot} reuse {@code LatestInvestmentSnapshotQuery}/{@code
 * InvestmentSnapshotFreshnessQuery}, summed per product across its holdings. Nothing here is
 * price-derived (PRD S3/S9). Each of these is read once for all products (issue #362).
 */
@Service
public class FiiPortfolioQuery {

  private final InvestmentProductRepository productRepository;
  private final InvestmentSubcategoryRepository subcategoryRepository;
  private final InvestmentHoldingRepository holdingRepository;
  private final TransferTradeLineRepository tradeLineRepository;
  private final InvestmentOpeningPositionRepository openingPositionRepository;
  private final LatestInvestmentSnapshotQuery latestSnapshotQuery;
  private final InvestmentSnapshotFreshnessQuery freshnessQuery;
  private final Clock clock;

  public FiiPortfolioQuery(
      InvestmentProductRepository productRepository,
      InvestmentSubcategoryRepository subcategoryRepository,
      InvestmentHoldingRepository holdingRepository,
      TransferTradeLineRepository tradeLineRepository,
      InvestmentOpeningPositionRepository openingPositionRepository,
      LatestInvestmentSnapshotQuery latestSnapshotQuery,
      InvestmentSnapshotFreshnessQuery freshnessQuery,
      Clock clock) {
    this.productRepository = productRepository;
    this.subcategoryRepository = subcategoryRepository;
    this.holdingRepository = holdingRepository;
    this.tradeLineRepository = tradeLineRepository;
    this.openingPositionRepository = openingPositionRepository;
    this.latestSnapshotQuery = latestSnapshotQuery;
    this.freshnessQuery = freshnessQuery;
    this.clock = clock;
  }

  /**
   * One row per FII product matching {@code status} (F023's status-filter pattern), ordered by
   * ticker (falling back to name for an untickered product). {@code asOf} drives both {@code
   * cotasHeld}/{@code amountContributed} (trades after it are excluded) and {@code
   * currentValue}/{@code latestSnapshotDate} (the latest snapshot on or before it). {@code
   * needsSnapshot} stays a "today" concept (Addendum - Month Selector): it is only ever computed -
   * and can only ever be {@code true} - when {@code asOf} is today; a past {@code asOf} always
   * reports {@code false} rather than being recomputed against that past date.
   */
  public List<FiiPortfolioRow> portfolio(InvestmentProductStatus status, LocalDate asOf) {
    LocalDate today = LocalDate.now(clock);
    Set<UUID> fiiSubcategoryIds = fiiSubcategoryIds();
    Set<UUID> staleHoldingIds =
        asOf.equals(today) ? freshnessQuery.staleHoldingIds(today) : Set.of();

    Map<UUID, List<InvestmentHolding>> holdingsByProduct =
        holdingRepository.findAll().stream()
            .collect(Collectors.groupingBy(InvestmentHolding::getProductId));
    Map<UUID, List<TransferTradeLine>> linesByProduct =
        tradeLineRepository.findAll().stream()
            .collect(Collectors.groupingBy(TransferTradeLine::productId));
    Map<UUID, List<InvestmentOpeningPosition>> positionsByHolding =
        openingPositionRepository.findAll().stream()
            .collect(Collectors.groupingBy(InvestmentOpeningPosition::getHoldingId));
    Map<UUID, InvestmentSnapshot> latestByHolding = latestSnapshotQuery.latestByHolding(asOf);

    List<FiiPortfolioRow> rows = new ArrayList<>();
    for (InvestmentProduct product : productRepository.findAll()) {
      if (!fiiSubcategoryIds.contains(product.getInvestmentSubcategoryId())) {
        continue;
      }
      List<InvestmentHolding> holdings = holdingsByProduct.getOrDefault(product.getId(), List.of());
      boolean hasOpenHolding = holdings.stream().anyMatch(h -> !h.isClosed());
      if (!matchesStatus(status, hasOpenHolding)) {
        continue;
      }
      ProductHistory history =
          new ProductHistory(
              holdings,
              linesByProduct.getOrDefault(product.getId(), List.of()),
              holdings.stream()
                  .flatMap(h -> positionsByHolding.getOrDefault(h.getId(), List.of()).stream())
                  .toList());
      rows.add(rowFor(product, history, latestByHolding, hasOpenHolding, staleHoldingIds, asOf));
    }
    return rows.stream()
        .sorted(
            Comparator.comparing((FiiPortfolioRow r) -> r.ticker() != null ? r.ticker() : r.name())
                .thenComparing(FiiPortfolioRow::productId))
        .toList();
  }

  /** {@link #portfolio}'s rows with their totals (F046, ADR 0038). */
  public FiiPortfolio portfolioWithTotals(InvestmentProductStatus status, LocalDate asOf) {
    List<FiiPortfolioRow> rows = portfolio(status, asOf);
    return new FiiPortfolio(
        rows,
        new FiiPortfolioTotals(
            sum(rows, FiiPortfolioRow::currentValue),
            sum(rows, FiiPortfolioRow::amountContributed),
            sum(rows, FiiPortfolioRow::cotasHeld)));
  }

  private static BigDecimal sum(
      List<FiiPortfolioRow> rows, Function<FiiPortfolioRow, BigDecimal> figure) {
    return rows.stream().map(figure).reduce(BigDecimal.ZERO, BigDecimal::add);
  }

  private static FiiPortfolioRow rowFor(
      InvestmentProduct product,
      ProductHistory history,
      Map<UUID, InvestmentSnapshot> latestByHolding,
      boolean hasOpenHolding,
      Set<UUID> staleHoldingIds,
      LocalDate asOf) {
    BigDecimal cotasHeld = BigDecimal.ZERO;
    BigDecimal amountContributed = BigDecimal.ZERO;
    for (TransferTradeLine line : history.lines()) {
      if (line.date().isAfter(asOf)) {
        continue;
      }
      boolean buy = line.side() == TradeSide.BUY;
      cotasHeld = buy ? cotasHeld.add(line.quantity()) : cotasHeld.subtract(line.quantity());
      BigDecimal total = line.quantity().multiply(line.unitPrice());
      amountContributed = buy ? amountContributed.add(total) : amountContributed.subtract(total);
    }
    // F038 (ADR 0033): an opening position counts like a BUY line dated its asOfDate.
    for (InvestmentOpeningPosition position : history.positions()) {
      if (position.getAsOfDate().isAfter(asOf)) {
        continue;
      }
      cotasHeld = cotasHeld.add(position.getQuantity());
      amountContributed = amountContributed.add(position.amountContributed());
    }

    BigDecimal currentValue = BigDecimal.ZERO;
    LocalDate latestSnapshotDate = null;
    boolean needsSnapshot = false;
    for (InvestmentHolding holding : history.holdings()) {
      InvestmentSnapshot latest = latestByHolding.get(holding.getId());
      if (latest != null) {
        currentValue = currentValue.add(latest.getBalance());
        LocalDate date = latest.getDate();
        if (latestSnapshotDate == null || date.isAfter(latestSnapshotDate)) {
          latestSnapshotDate = date;
        }
      }
      if (staleHoldingIds.contains(holding.getId())) {
        needsSnapshot = true;
      }
    }

    return new FiiPortfolioRow(
        product.getId(),
        product.getTicker(),
        product.getName(),
        product.getSegmentId(),
        cotasHeld,
        amountContributed,
        currentValue,
        latestSnapshotDate,
        needsSnapshot,
        hasOpenHolding);
  }

  private static boolean matchesStatus(InvestmentProductStatus status, boolean hasOpenHolding) {
    return switch (status) {
      case ALL -> true;
      case OPEN -> hasOpenHolding;
      case CLOSED -> !hasOpenHolding;
    };
  }

  /**
   * Every sub-category named exactly {@link AllocationPlanService#FII_SUBCATEGORY_NAME} (normally
   * exactly one, seeded by the migration under "Variable Income").
   */
  private Set<UUID> fiiSubcategoryIds() {
    Set<UUID> ids = new HashSet<>();
    for (InvestmentSubcategory subcategory : subcategoryRepository.findAll()) {
      if (AllocationPlanService.FII_SUBCATEGORY_NAME.equals(subcategory.getName())) {
        ids.add(subcategory.getId());
      }
    }
    return ids;
  }

  /** One product's holdings, trade lines and opening positions. */
  private record ProductHistory(
      List<InvestmentHolding> holdings,
      List<TransferTradeLine> lines,
      List<InvestmentOpeningPosition> positions) {}
}
