package com.chm.myfinances.application.investmentreport;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.chm.myfinances.application.investmentproduct.InvestmentProductNotFoundException;
import com.chm.myfinances.domain.investmentholding.InvestmentHolding;
import com.chm.myfinances.domain.investmentopeningposition.InvestmentOpeningPosition;
import com.chm.myfinances.domain.investmentproduct.InvestmentProduct;
import com.chm.myfinances.domain.transfer.TradeSide;
import com.chm.myfinances.testsupport.TestClocks;
import com.chm.myfinances.testsupport.fakes.FakeInvestmentHoldingRepository;
import com.chm.myfinances.testsupport.fakes.FakeInvestmentOpeningPositionRepository;
import com.chm.myfinances.testsupport.fakes.FakeInvestmentProductRepository;
import com.chm.myfinances.testsupport.fakes.FakeInvestmentSnapshotRepository;
import com.chm.myfinances.testsupport.fakes.FakeTransferTradeLineRepository;
import com.chm.myfinances.testsupport.mothers.InvestmentHoldingMother;
import com.chm.myfinances.testsupport.mothers.InvestmentProductMother;
import com.chm.myfinances.testsupport.mothers.InvestmentSnapshotMother;
import com.chm.myfinances.testsupport.mothers.TransferTradeLineMother;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/**
 * Tests for {@link InvestmentValueSeriesQuery} (F009 spec, rewired onto holdings by F022/ADR 0020;
 * reworked onto {@code TransferTradeLine}s by F027/ADR 0024): per product and month-end (the
 * current month at today) the sum of its holdings' latest snapshot values, the month's
 * contributions (BUY lines add, SELL lines subtract) and the running units. Raw data only.
 */
class InvestmentValueSeriesQueryTest {

  private static final LocalDate TODAY = LocalDate.of(2026, 6, 15);
  private static final UUID CHECKING_ID = UUID.randomUUID();

  private final FakeInvestmentProductRepository productRepository =
      new FakeInvestmentProductRepository();
  private final FakeInvestmentHoldingRepository holdingRepository =
      new FakeInvestmentHoldingRepository();
  private final FakeInvestmentSnapshotRepository snapshotRepository =
      new FakeInvestmentSnapshotRepository();
  private final FakeInvestmentOpeningPositionRepository positionRepository =
      new FakeInvestmentOpeningPositionRepository();
  private final FakeTransferTradeLineRepository tradeLineRepository =
      new FakeTransferTradeLineRepository();
  private final Clock clock = TestClocks.fixedAtStartOf(TODAY);
  private final InvestmentValueSeriesQuery query =
      new InvestmentValueSeriesQuery(
          productRepository,
          holdingRepository,
          snapshotRepository,
          tradeLineRepository,
          positionRepository,
          clock);

  private final UUID brokerId = UUID.randomUUID();
  private final Map<UUID, InvestmentHolding> holdingByProduct = new HashMap<>();
  private InvestmentProduct product;

  @BeforeEach
  void setUp() {
    product = newProduct("Fund");
  }

  private InvestmentProduct newProduct(String name) {
    InvestmentProduct created =
        productRepository.save(InvestmentProductMother.product().withName(name).build());
    holdingByProduct.put(
        created.getId(),
        holdingRepository.save(
            InvestmentHoldingMother.holding()
                .withProductId(created.getId())
                .withAccountId(brokerId)
                .build()));
    return created;
  }

  private void snapshot(InvestmentProduct target, LocalDate date, String balance) {
    snapshotRepository.save(
        InvestmentSnapshotMother.snapshot(
            holdingByProduct.get(target.getId()).getId(), date, balance));
  }

  private void buy(InvestmentProduct target, LocalDate date, String amount, String quantity) {
    trade(target, date, TradeSide.BUY, amount, quantity);
  }

  private void sell(InvestmentProduct target, LocalDate date, String amount, String quantity) {
    trade(target, date, TradeSide.SELL, amount, quantity);
  }

  /**
   * {@code amount} is the line's total (quantity * unitPrice); {@code quantity} may be null (unit
   * price becomes the whole amount, matching "a trade with no quantity still moves cash").
   */
  private void trade(
      InvestmentProduct target, LocalDate date, TradeSide side, String amount, String quantity) {
    BigDecimal qty = quantity == null ? BigDecimal.ONE : new BigDecimal(quantity);
    BigDecimal unitPrice = new BigDecimal(amount).divide(qty, 8, java.math.RoundingMode.HALF_UP);
    tradeLineRepository.add(
        TransferTradeLineMother.tradeLine()
            .withToAccountId(brokerId)
            .withProductId(target.getId())
            .withSide(side)
            .on(date)
            .withFromAccountId(CHECKING_ID)
            .withQuantity(qty)
            .withUnitPrice(unitPrice)
            .build());
  }

  private List<SeriesPoint> points(YearMonth from, YearMonth to) {
    List<ProductSeries> series = query.series(from, to, product.getId());
    assertThat(series).hasSize(1);
    assertThat(series.get(0).productId()).isEqualTo(product.getId());
    return series.get(0).points();
  }

  @Test
  void valueIsNullBeforeTheFirstSnapshotAndTheLatestOnOrBeforeMonthEndAfter() {
    snapshot(product, LocalDate.of(2026, 2, 10), "100.00");
    snapshot(product, LocalDate.of(2026, 2, 28), "120.00");
    snapshot(product, LocalDate.of(2026, 4, 5), "150.00");

    List<SeriesPoint> points = points(YearMonth.of(2026, 1), YearMonth.of(2026, 4));

    assertThat(points)
        .extracting(SeriesPoint::month)
        .containsExactly(
            YearMonth.of(2026, 1),
            YearMonth.of(2026, 2),
            YearMonth.of(2026, 3),
            YearMonth.of(2026, 4));
    assertThat(points.get(0).value()).isNull();
    assertThat(points.get(1).value()).isEqualByComparingTo("120.00");
    // No snapshot in March: the February value carries forward to month-end.
    assertThat(points.get(2).value()).isEqualByComparingTo("120.00");
    assertThat(points.get(3).value()).isEqualByComparingTo("150.00");
  }

  @Test
  void theCurrentMonthIsEvaluatedAtTodayNotAtMonthEnd() {
    snapshot(product, LocalDate.of(2026, 6, 10), "200.00");
    snapshot(product, LocalDate.of(2026, 6, 20), "999.00");

    List<SeriesPoint> points = points(YearMonth.of(2026, 5), YearMonth.of(2026, 6));

    assertThat(points.get(0).value()).isNull();
    assertThat(points.get(1).value()).isEqualByComparingTo("200.00");
  }

  @Test
  void aZeroSnapshotIsAValueNotAGap() {
    snapshot(product, LocalDate.of(2026, 2, 28), "0.00");

    assertThat(points(YearMonth.of(2026, 2), YearMonth.of(2026, 2)).get(0).value())
        .isEqualByComparingTo("0");
  }

  @Test
  void contributedIsTheMonthsBuysMinusSellsAsCashMoved() {
    buy(product, LocalDate.of(2026, 3, 5), "1000.00", "10");
    buy(product, LocalDate.of(2026, 3, 20), "500.50", "5");
    sell(product, LocalDate.of(2026, 3, 25), "400.00", "4");
    sell(product, LocalDate.of(2026, 4, 2), "100.00", "1");

    List<SeriesPoint> points = points(YearMonth.of(2026, 2), YearMonth.of(2026, 4));

    assertThat(points.get(0).contributed()).isEqualByComparingTo("0");
    assertThat(points.get(1).contributed()).isEqualByComparingTo("1100.50");
    assertThat(points.get(2).contributed()).isEqualByComparingTo("-100.00");
  }

  @Test
  void contributedIgnoresOtherProductsAndTradesOutsideTheMonth() {
    InvestmentProduct other = newProduct("Other");
    buy(other, LocalDate.of(2026, 3, 5), "777.00", "7");
    buy(product, LocalDate.of(2026, 2, 28), "10.00", "1");
    buy(product, LocalDate.of(2026, 4, 1), "20.00", "2");

    assertThat(points(YearMonth.of(2026, 3), YearMonth.of(2026, 3)).get(0).contributed())
        .isEqualByComparingTo("0");
  }

  @Test
  void unitsAreTheRunningBuysMinusSellsOfQuantity() {
    buy(product, LocalDate.of(2026, 2, 10), "1000.00", "10");
    buy(product, LocalDate.of(2026, 3, 10), "500.00", "5.5");
    sell(product, LocalDate.of(2026, 4, 10), "300.00", "3");

    List<SeriesPoint> points = points(YearMonth.of(2026, 1), YearMonth.of(2026, 5));

    // Before the first trade a product that does have quantities holds 0 units.
    assertThat(points.get(0).units()).isEqualByComparingTo("0");
    assertThat(points.get(1).units()).isEqualByComparingTo("10");
    assertThat(points.get(2).units()).isEqualByComparingTo("15.5");
    assertThat(points.get(3).units()).isEqualByComparingTo("12.5");
    assertThat(points.get(4).units()).isEqualByComparingTo("12.5");
  }

  @Test
  void aTradeWithASmallQuantityStillMovesCashAndUnits() {
    buy(product, LocalDate.of(2026, 2, 10), "1000.00", "10");
    buy(product, LocalDate.of(2026, 3, 10), "50.00", "0.5");

    List<SeriesPoint> points = points(YearMonth.of(2026, 2), YearMonth.of(2026, 3));

    assertThat(points.get(1).units()).isEqualByComparingTo("10.5");
    assertThat(points.get(1).contributed()).isEqualByComparingTo("50.00");
  }

  @Test
  void withoutAProductIdThereIsOneSeriesPerProduct() {
    InvestmentProduct other = newProduct("Other");
    snapshot(other, LocalDate.of(2026, 3, 31), "42.00");

    List<ProductSeries> series = query.series(YearMonth.of(2026, 3), YearMonth.of(2026, 3), null);

    assertThat(series)
        .extracting(ProductSeries::productId)
        .containsExactlyInAnyOrder(product.getId(), other.getId());
    assertThat(
            series.stream()
                .filter(s -> s.productId().equals(other.getId()))
                .findFirst()
                .orElseThrow()
                .points()
                .get(0)
                .value())
        .isEqualByComparingTo("42.00");
  }

  @Test
  void monthsAfterTheCurrentMonthAreNotIncluded() {
    List<SeriesPoint> points = points(YearMonth.of(2026, 5), YearMonth.of(2026, 9));

    assertThat(points)
        .extracting(SeriesPoint::month)
        .containsExactly(YearMonth.of(2026, 5), YearMonth.of(2026, 6));
  }

  @Test
  void anUnknownProductIsNotFound() {
    assertThatThrownBy(
            () -> query.series(YearMonth.of(2026, 1), YearMonth.of(2026, 2), UUID.randomUUID()))
        .isInstanceOf(InvestmentProductNotFoundException.class);
  }

  @Test
  void aReversedRangeIsRejected() {
    assertThatThrownBy(() -> query.series(YearMonth.of(2026, 3), YearMonth.of(2026, 1), null))
        .isInstanceOf(InvalidValueSeriesRangeException.class);
  }

  @Test
  void anExcessiveRangeIsRejected() {
    assertThatThrownBy(() -> query.series(YearMonth.of(1990, 1), YearMonth.of(2026, 1), null))
        .isInstanceOf(InvalidValueSeriesRangeException.class);
  }

  @Test
  void aProductHeldAtTwoAccountsSumsBothHoldingsAtEveryPoint() {
    InvestmentHolding secondHolding =
        holdingRepository.save(
            InvestmentHoldingMother.holding().withProductId(product.getId()).build());
    snapshot(product, LocalDate.of(2026, 2, 28), "100.00");
    snapshotRepository.save(
        InvestmentSnapshotMother.snapshot(
            secondHolding.getId(), LocalDate.of(2026, 2, 28), "50.00"));

    List<SeriesPoint> points = points(YearMonth.of(2026, 2), YearMonth.of(2026, 2));

    assertThat(points.get(0).value()).isEqualByComparingTo("150.00");
  }

  // --- F038: an opening position counts like a BUY line dated its asOfDate -------------------

  private void position(InvestmentProduct target, LocalDate asOf, String quantity, String price) {
    positionRepository.save(
        InvestmentOpeningPosition.create(
            UUID.randomUUID(),
            holdingByProduct.get(target.getId()).getId(),
            asOf,
            new BigDecimal(quantity),
            new BigDecimal(price)));
  }

  @Test
  void anOpeningPositionCountsForUnitsFromItsMonthOnAndForContributedInThatMonthOnly() {
    position(product, LocalDate.of(2026, 3, 15), "40", "150.00");

    List<SeriesPoint> points = points(YearMonth.of(2026, 2), YearMonth.of(2026, 5));

    assertThat(points)
        .extracting(SeriesPoint::units)
        .satisfiesExactly(
            feb -> assertThat(feb).isEqualByComparingTo("0"),
            mar -> assertThat(mar).isEqualByComparingTo("40"),
            apr -> assertThat(apr).isEqualByComparingTo("40"),
            may -> assertThat(may).isEqualByComparingTo("40"));
    assertThat(points)
        .extracting(SeriesPoint::contributed)
        .satisfiesExactly(
            feb -> assertThat(feb).isEqualByComparingTo("0"),
            mar -> assertThat(mar).isEqualByComparingTo("6000.00"),
            apr -> assertThat(apr).isEqualByComparingTo("0"),
            may -> assertThat(may).isEqualByComparingTo("0"));
  }

  @Test
  void theMonthlyContributedFiguresSumToTheFiiPortfolioAmountContributed() {
    position(product, LocalDate.of(2026, 1, 31), "40", "150.00");
    buy(product, LocalDate.of(2026, 2, 10), "1000.00", "10");
    sell(product, LocalDate.of(2026, 4, 10), "300.00", "2");

    List<SeriesPoint> points = points(YearMonth.of(2026, 1), YearMonth.of(2026, 6));

    BigDecimal total =
        points.stream().map(SeriesPoint::contributed).reduce(BigDecimal.ZERO, BigDecimal::add);
    // The FII page's amountContributed for the same data: 6000 + 1000 - 300.
    assertThat(total).isEqualByComparingTo("6700.00");
    assertThat(points.get(points.size() - 1).units()).isEqualByComparingTo("48");
  }

  @Test
  void aPositionAfterTheEvaluatedPointIsIgnoredAndUnitsStayNullWithNeitherLinesNorPositions() {
    position(product, LocalDate.of(2026, 6, 10), "40", "150.00");

    // May's point is before the position (0 units: the product has a position, so units is not
    // null); June's point is today (2026-06-15), after it.
    List<SeriesPoint> points = points(YearMonth.of(2026, 5), YearMonth.of(2026, 6));

    assertThat(points.get(0).units()).isEqualByComparingTo("0");
    assertThat(points.get(1).units()).isEqualByComparingTo("40");
    InvestmentProduct untouched = newProduct("Untouched");
    assertThat(query.series(YearMonth.of(2026, 5), YearMonth.of(2026, 6), untouched.getId()))
        .singleElement()
        .satisfies(
            series -> assertThat(series.points()).allSatisfy(p -> assertThat(p.units()).isNull()));
  }

  // --- F046: the series summed over every product --------------------------------------------

  @Test
  void totalSumsValueAndContributedPerMonthAcrossProducts() {
    InvestmentProduct other = newProduct("Other");
    snapshot(product, LocalDate.of(2026, 3, 31), "100.10");
    snapshot(other, LocalDate.of(2026, 3, 31), "200.20");
    snapshot(product, LocalDate.of(2026, 4, 30), "110.00");
    buy(product, LocalDate.of(2026, 3, 5), "90.00", "9");
    buy(other, LocalDate.of(2026, 3, 6), "180.00", "18");
    sell(other, LocalDate.of(2026, 4, 6), "30.00", "3");

    List<TotalSeriesPoint> total = query.total(YearMonth.of(2026, 3), YearMonth.of(2026, 4));

    assertThat(total)
        .extracting(TotalSeriesPoint::month)
        .containsExactly(YearMonth.of(2026, 3), YearMonth.of(2026, 4));
    assertThat(total.get(0).value()).isEqualByComparingTo("300.30");
    assertThat(total.get(0).contributed()).isEqualByComparingTo("270.00");
    // April: the other product's March value carries forward.
    assertThat(total.get(1).value()).isEqualByComparingTo("310.20");
    assertThat(total.get(1).contributed()).isEqualByComparingTo("-30.00");
  }

  @Test
  void aProductWithNoPointInAMonthAddsNothingToTheTotal() {
    InvestmentProduct late = newProduct("Late");
    snapshot(product, LocalDate.of(2026, 2, 28), "100.00");
    snapshot(late, LocalDate.of(2026, 3, 31), "50.00");

    List<TotalSeriesPoint> total = query.total(YearMonth.of(2026, 1), YearMonth.of(2026, 3));

    // No product had a value in January: no value, which is not a value of zero.
    assertThat(total.get(0).value()).isNull();
    assertThat(total.get(0).contributed()).isEqualByComparingTo("0");
    assertThat(total.get(1).value()).isEqualByComparingTo("100.00");
    assertThat(total.get(2).value()).isEqualByComparingTo("150.00");
  }

  @Test
  void contributedToDateIsTheRunningTotalIncludingWhatCameBeforeTheRange() {
    position(product, LocalDate.of(2025, 11, 15), "10", "100.00");
    buy(product, LocalDate.of(2026, 1, 10), "500.00", "5");
    buy(product, LocalDate.of(2026, 3, 10), "200.00", "2");
    sell(product, LocalDate.of(2026, 4, 10), "300.00", "3");

    List<TotalSeriesPoint> total = query.total(YearMonth.of(2026, 3), YearMonth.of(2026, 5));

    assertThat(total)
        .extracting(TotalSeriesPoint::contributedToDate)
        .satisfiesExactly(
            mar -> assertThat(mar).isEqualByComparingTo("1700.00"),
            apr -> assertThat(apr).isEqualByComparingTo("1400.00"),
            may -> assertThat(may).isEqualByComparingTo("1400.00"));
  }

  @Test
  void totalDefaultsToTheSixMonthsUpToTheCurrentOne() {
    assertThat(query.total(null, null))
        .extracting(TotalSeriesPoint::month)
        .containsExactly(
            YearMonth.of(2026, 1),
            YearMonth.of(2026, 2),
            YearMonth.of(2026, 3),
            YearMonth.of(2026, 4),
            YearMonth.of(2026, 5),
            YearMonth.of(2026, 6));
    // `from` defaults to five months before whatever `to` is asked for.
    assertThat(query.total(null, YearMonth.of(2026, 3)))
        .extracting(TotalSeriesPoint::month)
        .startsWith(YearMonth.of(2025, 10))
        .hasSize(6);
  }

  @Test
  void totalHasAPointPerMonthAndNoneAfterTheCurrentOneEvenWithoutProducts() {
    InvestmentValueSeriesQuery empty =
        new InvestmentValueSeriesQuery(
            new FakeInvestmentProductRepository(),
            new FakeInvestmentHoldingRepository(),
            new FakeInvestmentSnapshotRepository(),
            new FakeTransferTradeLineRepository(),
            new FakeInvestmentOpeningPositionRepository(),
            clock);

    List<TotalSeriesPoint> total = empty.total(YearMonth.of(2026, 5), YearMonth.of(2026, 9));

    assertThat(total)
        .extracting(TotalSeriesPoint::month)
        .containsExactly(YearMonth.of(2026, 5), YearMonth.of(2026, 6));
    assertThat(total)
        .allSatisfy(
            point -> {
              assertThat(point.value()).isNull();
              assertThat(point.contributed()).isEqualByComparingTo("0");
              assertThat(point.contributedToDate()).isEqualByComparingTo("0");
            });
  }

  @Test
  void totalRejectsTheRangesSeriesRejects() {
    assertThatThrownBy(() -> query.total(YearMonth.of(2026, 3), YearMonth.of(2026, 1)))
        .isInstanceOf(InvalidValueSeriesRangeException.class);
    assertThatThrownBy(() -> query.total(YearMonth.of(1990, 1), YearMonth.of(2026, 1)))
        .isInstanceOf(InvalidValueSeriesRangeException.class);
  }

  @Test
  void everyProductsSeriesKeepsItsOwnHoldingsTradesAndPositionsInNameOrder() {
    InvestmentProduct unheld =
        productRepository.save(InvestmentProductMother.product().withName("Aardvark").build());
    InvestmentProduct other = newProduct("Other");
    InvestmentHolding closed =
        InvestmentHoldingMother.holding().withProductId(product.getId()).build();
    closed.close(LocalDate.of(2026, 3, 10));
    holdingRepository.save(closed);
    snapshot(product, LocalDate.of(2026, 2, 10), "100.10");
    snapshotRepository.save(
        InvestmentSnapshotMother.snapshot(closed.getId(), LocalDate.of(2026, 2, 5), "50.05"));
    snapshotRepository.save(
        InvestmentSnapshotMother.snapshot(closed.getId(), LocalDate.of(2026, 3, 10), "0.00"));
    buy(product, LocalDate.of(2026, 2, 3), "20.00", "2");
    position(other, LocalDate.of(2026, 3, 5), "4", "5.00");

    List<ProductSeries> series = query.series(YearMonth.of(2026, 2), YearMonth.of(2026, 3), null);

    assertThat(series)
        .extracting(ProductSeries::productId)
        .containsExactly(unheld.getId(), product.getId(), other.getId());
    assertThat(series.get(0).points())
        .containsExactly(
            new SeriesPoint(YearMonth.of(2026, 2), null, BigDecimal.ZERO, BigDecimal.ZERO, null),
            new SeriesPoint(YearMonth.of(2026, 3), null, BigDecimal.ZERO, BigDecimal.ZERO, null));
    assertThat(series.get(1).points())
        .extracting(SeriesPoint::value)
        .containsExactly(new BigDecimal("150.15"), new BigDecimal("100.10"));
    assertThat(series.get(1).points())
        .extracting(SeriesPoint::units)
        .containsExactly(new BigDecimal("2"), new BigDecimal("2"));
    assertThat(series.get(2).points()).extracting(SeriesPoint::value).containsOnlyNulls();
    assertThat(series.get(2).points())
        .extracting(SeriesPoint::units)
        .containsExactly(BigDecimal.ZERO, new BigDecimal("4.00000000"));

    List<TotalSeriesPoint> total = query.total(YearMonth.of(2026, 3), YearMonth.of(2026, 3));

    assertThat(total)
        .singleElement()
        .satisfies(
            march -> {
              assertThat(march.value()).isEqualByComparingTo("100.10");
              assertThat(march.contributed()).isEqualByComparingTo("20.00");
              assertThat(march.contributedToDate()).isEqualByComparingTo("40.00");
            });
  }

  // --- F049: each product's own running contributed to date ----------------------------------

  @Test
  void aProductsContributedToDateStartsFromWhatItContributedBeforeTheRange() {
    position(product, LocalDate.of(2025, 11, 15), "10", "100.00");
    buy(product, LocalDate.of(2026, 1, 10), "500.00", "5");
    sell(product, LocalDate.of(2026, 2, 28), "100.00", "1");
    buy(product, LocalDate.of(2026, 3, 10), "200.00", "2");
    sell(product, LocalDate.of(2026, 4, 10), "300.00", "3");

    List<SeriesPoint> points = points(YearMonth.of(2026, 3), YearMonth.of(2026, 5));

    assertThat(points)
        .extracting(SeriesPoint::contributedToDate)
        .satisfiesExactly(
            mar -> assertThat(mar).isEqualByComparingTo("1600.00"),
            apr -> assertThat(apr).isEqualByComparingTo("1300.00"),
            may -> assertThat(may).isEqualByComparingTo("1300.00"));
  }

  @Test
  void aProductWithNoHistoryHasContributedNothingToDate() {
    buy(newProduct("Other"), LocalDate.of(2026, 1, 10), "500.00", "5");

    assertThat(points(YearMonth.of(2026, 1), YearMonth.of(2026, 3)))
        .allSatisfy(point -> assertThat(point.contributedToDate()).isEqualByComparingTo("0"));
  }

  @Test
  void theProductsContributedToDateSumsToTheTotalsInEveryMonth() {
    InvestmentProduct other = newProduct("Other");
    position(product, LocalDate.of(2025, 12, 1), "10", "100.00");
    position(other, LocalDate.of(2026, 3, 5), "4", "5.00");
    buy(product, LocalDate.of(2026, 2, 3), "20.00", "2");
    buy(other, LocalDate.of(2026, 1, 9), "70.00", "7");
    sell(other, LocalDate.of(2026, 4, 9), "30.00", "3");

    List<ProductSeries> series = query.series(YearMonth.of(2026, 2), YearMonth.of(2026, 5), null);
    List<TotalSeriesPoint> total = query.total(YearMonth.of(2026, 2), YearMonth.of(2026, 5));

    for (int month = 0; month < total.size(); month++) {
      int index = month;
      assertThat(
              series.stream()
                  .map(s -> s.points().get(index).contributedToDate())
                  .reduce(BigDecimal.ZERO, BigDecimal::add))
          .isEqualByComparingTo(total.get(month).contributedToDate());
    }
    assertThat(total.get(total.size() - 1).contributedToDate()).isEqualByComparingTo("1080.00");
  }
}
