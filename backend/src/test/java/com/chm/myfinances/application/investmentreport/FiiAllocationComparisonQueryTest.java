package com.chm.myfinances.application.investmentreport;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

import com.chm.myfinances.application.allocationplan.AllocationPlanService;
import com.chm.myfinances.application.investmentsnapshot.InvestmentSnapshotFreshnessQuery;
import com.chm.myfinances.application.investmentsnapshot.LatestInvestmentSnapshotQuery;
import com.chm.myfinances.domain.allocationplan.AllocationPlanEntry;
import com.chm.myfinances.domain.investmentholding.InvestmentHolding;
import com.chm.myfinances.domain.investmentproduct.InvestmentProduct;
import com.chm.myfinances.domain.investmentsegment.InvestmentSegment;
import com.chm.myfinances.domain.investmentsubcategory.InvestmentSubcategory;
import com.chm.myfinances.testsupport.TestClocks;
import com.chm.myfinances.testsupport.fakes.FakeAllocationPlanRepository;
import com.chm.myfinances.testsupport.fakes.FakeAllocationPlanVersionRepository;
import com.chm.myfinances.testsupport.fakes.FakeInvestmentHoldingRepository;
import com.chm.myfinances.testsupport.fakes.FakeInvestmentOpeningPositionRepository;
import com.chm.myfinances.testsupport.fakes.FakeInvestmentProductRepository;
import com.chm.myfinances.testsupport.fakes.FakeInvestmentSegmentRepository;
import com.chm.myfinances.testsupport.fakes.FakeInvestmentSnapshotRepository;
import com.chm.myfinances.testsupport.fakes.FakeInvestmentSubcategoryRepository;
import com.chm.myfinances.testsupport.fakes.FakeTransferTradeLineRepository;
import com.chm.myfinances.testsupport.mothers.InvestmentHoldingMother;
import com.chm.myfinances.testsupport.mothers.InvestmentProductMother;
import com.chm.myfinances.testsupport.mothers.InvestmentSnapshotMother;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** Tests for {@link FiiAllocationComparisonQuery} (F046): actual against planned, row by row. */
class FiiAllocationComparisonQueryTest {

  private static final LocalDate TODAY = LocalDate.of(2026, 6, 15);

  private final FakeInvestmentProductRepository productRepository =
      new FakeInvestmentProductRepository();
  private final FakeInvestmentSubcategoryRepository subcategoryRepository =
      new FakeInvestmentSubcategoryRepository();
  private final FakeInvestmentHoldingRepository holdingRepository =
      new FakeInvestmentHoldingRepository();
  private final FakeInvestmentSnapshotRepository snapshotRepository =
      new FakeInvestmentSnapshotRepository();
  private final FakeTransferTradeLineRepository tradeLineRepository =
      new FakeTransferTradeLineRepository();
  private final FakeInvestmentSegmentRepository segmentRepository =
      new FakeInvestmentSegmentRepository();
  private final FakeAllocationPlanRepository planRepository = new FakeAllocationPlanRepository();
  private final FakeAllocationPlanVersionRepository versionRepository =
      new FakeAllocationPlanVersionRepository();
  private final Clock clock = TestClocks.fixedAtStartOf(TODAY);
  private final LatestInvestmentSnapshotQuery latestSnapshotQuery =
      new LatestInvestmentSnapshotQuery(snapshotRepository, holdingRepository);
  private final InvestmentSnapshotFreshnessQuery freshnessQuery =
      new InvestmentSnapshotFreshnessQuery(
          latestSnapshotQuery,
          tradeLineRepository,
          holdingRepository,
          new FakeInvestmentOpeningPositionRepository());
  private final FiiPortfolioQuery portfolioQuery =
      new FiiPortfolioQuery(
          productRepository,
          subcategoryRepository,
          holdingRepository,
          tradeLineRepository,
          new FakeInvestmentOpeningPositionRepository(),
          latestSnapshotQuery,
          freshnessQuery,
          clock);
  private final AllocationPlanService allocationPlanService =
      new AllocationPlanService(
          planRepository,
          versionRepository,
          productRepository,
          subcategoryRepository,
          new com.chm.myfinances.testsupport.fakes.FakeIdGenerator(),
          new com.chm.myfinances.application.auditlog.AuditRecorder(
              new com.chm.myfinances.testsupport.fakes.FakeAuditLog(),
              com.chm.myfinances.application.auditlog.AuditReferenceLabels.none()));
  private final FiiAllocationQuery query =
      new FiiAllocationQuery(
          portfolioQuery, allocationPlanService, productRepository, segmentRepository, clock);
  private final FiiAllocationComparisonQuery comparisonQuery =
      new FiiAllocationComparisonQuery(query);

  private final UUID fiiSubcategoryId =
      subcategoryRepository
          .save(
              InvestmentSubcategory.reconstitute(
                  UUID.randomUUID(), UUID.randomUUID(), AllocationPlanService.FII_SUBCATEGORY_NAME))
          .getId();

  private InvestmentProduct fiiProduct(String name, String ticker, UUID segmentId) {
    return productRepository.save(
        InvestmentProductMother.product()
            .withName(name)
            .withInvestmentSubcategoryId(fiiSubcategoryId)
            .withTicker(ticker)
            .withSegmentId(segmentId)
            .build());
  }

  private InvestmentHolding withSnapshot(InvestmentProduct product, String value) {
    InvestmentHolding holding =
        holdingRepository.save(
            InvestmentHoldingMother.holding().withProductId(product.getId()).build());
    snapshotRepository.save(
        InvestmentSnapshotMother.snapshot(holding.getId(), TODAY.minusDays(1), value));
    return holding;
  }

  private UUID segment(String name) {
    return segmentRepository.save(InvestmentSegment.reconstitute(UUID.randomUUID(), name)).getId();
  }

  private void plan(AllocationPlanEntry... entries) {
    allocationPlanService.setAllocation(List.of(entries), YearMonth.from(TODAY));
  }

  private static AllocationPlanEntry target(InvestmentProduct product, String percentage) {
    return new AllocationPlanEntry(product.getId(), new BigDecimal(percentage));
  }

  private List<FiiAllocationComparisonRow> compare(FiiAllocationGroupBy groupBy) {
    return comparisonQuery.compare(groupBy, YearMonth.from(TODAY));
  }

  @Test
  void aPlannedOnlySegmentHasActualZeroAndAnActualOnlyOneHasPlannedZero() {
    UUID malls = segment("Malls");
    UUID offices = segment("Offices");
    InvestmentProduct held = fiiProduct("Mall Fund", "MALL11", malls);
    InvestmentProduct wanted = fiiProduct("Office Fund", "OFFC11", offices);
    withSnapshot(held, "500.00");
    plan(target(wanted, "100.00"));

    List<FiiAllocationComparisonRow> rows = compare(FiiAllocationGroupBy.SEGMENT);

    assertThat(rows).extracting(FiiAllocationComparisonRow::key).containsExactly(malls, offices);
    assertThat(rows.get(0).actualPercent()).isEqualByComparingTo("100");
    assertThat(rows.get(0).plannedPercent()).isEqualByComparingTo("0");
    assertThat(rows.get(0).differencePoints()).isEqualByComparingTo("100.0");
    assertThat(rows.get(1).actualPercent()).isEqualByComparingTo("0");
    assertThat(rows.get(1).plannedPercent()).isEqualByComparingTo("100");
    assertThat(rows.get(1).differencePoints()).isEqualByComparingTo("-100.0");
    assertThat(rows).allSatisfy(row -> assertThat(row.segmentId()).isNull());
  }

  @Test
  void anActualOnlyTickerHasPlannedZeroAndTickerRowsCarryTheirSegment() {
    UUID malls = segment("Malls");
    InvestmentProduct planned = fiiProduct("Alpha Fund", "ALPH11", malls);
    InvestmentProduct unplanned = fiiProduct("Beta Fund", "BETA11", null);
    withSnapshot(planned, "700.00");
    withSnapshot(unplanned, "300.00");
    plan(target(planned, "100.00"));

    List<FiiAllocationComparisonRow> rows = compare(FiiAllocationGroupBy.TICKER);

    assertThat(rows)
        .extracting(FiiAllocationComparisonRow::label)
        .containsExactly("ALPH11", "BETA11");
    assertThat(rows.get(0).segmentId()).isEqualTo(malls);
    assertThat(rows.get(1).segmentId()).isNull();
    assertThat(rows.get(1).actualPercent()).isEqualByComparingTo("30");
    assertThat(rows.get(1).plannedPercent()).isEqualByComparingTo("0");
    assertThat(rows.get(1).differencePoints()).isEqualByComparingTo("30.0");
  }

  @Test
  void theNoSegmentBucketMergesAcrossBothBases() {
    InvestmentProduct unsegmented = fiiProduct("Beta Fund", "BETA11", null);
    withSnapshot(unsegmented, "300.00");
    plan(target(unsegmented, "100.00"));

    List<FiiAllocationComparisonRow> rows = compare(FiiAllocationGroupBy.SEGMENT);

    assertThat(rows).hasSize(1);
    assertThat(rows.get(0).key()).isNull();
    assertThat(rows.get(0).label()).isEqualTo("No segment");
    assertThat(rows.get(0).differencePoints()).isEqualByComparingTo("0.0");
  }

  @Test
  void theDifferenceIsRoundedHalfUpToOneDecimal() {
    InvestmentProduct a = fiiProduct("Alpha Fund", "ALPH11", null);
    InvestmentProduct b = fiiProduct("Beta Fund", "BETA11", null);
    withSnapshot(a, "5005.00");
    withSnapshot(b, "4995.00");
    plan(target(a, "50.00"), target(b, "50.00"));

    List<FiiAllocationComparisonRow> rows = compare(FiiAllocationGroupBy.TICKER);

    // 50.05 - 50.00 = 0.05 and 49.95 - 50.00 = -0.05: half rounds away from zero.
    assertThat(rows.get(0).differencePoints()).isEqualTo(new BigDecimal("0.1"));
    assertThat(rows.get(1).differencePoints()).isEqualTo(new BigDecimal("-0.1"));
  }

  @Test
  void rowsAreOrderedByActualDescendingThenLabel() {
    InvestmentProduct small = fiiProduct("Small Fund", "SMAL11", null);
    InvestmentProduct big = fiiProduct("Big Fund", "BIGG11", null);
    InvestmentProduct zeta = fiiProduct("Zeta Fund", "ZETA11", null);
    InvestmentProduct delta = fiiProduct("Delta Fund", "DELT11", null);
    withSnapshot(small, "100.00");
    withSnapshot(big, "900.00");
    plan(target(zeta, "80.00"), target(delta, "20.00"));

    assertThat(compare(FiiAllocationGroupBy.TICKER))
        .extracting(FiiAllocationComparisonRow::label)
        .containsExactly("BIGG11", "SMAL11", "DELT11", "ZETA11");
  }

  @Test
  void neitherHoldingsNorAPlanGivesNoRows() {
    assertThat(compare(FiiAllocationGroupBy.SEGMENT)).isEmpty();
  }

  @Test
  void theMonthsOwnPlanVersionAndEveryHoldingOfAProductCount() {
    InvestmentProduct alpha = fiiProduct("Alpha Fund", "ALPH11", null);
    InvestmentProduct beta = fiiProduct("Beta Fund", "BETA11", null);
    withSnapshot(alpha, "100.00");
    withSnapshot(alpha, "200.00");
    withSnapshot(beta, "100.00");
    allocationPlanService.setAllocation(List.of(target(alpha, "100.00")), YearMonth.of(2026, 1));
    allocationPlanService.setAllocation(
        List.of(target(alpha, "10.00"), target(beta, "90.00")), YearMonth.of(2026, 5));
    allocationPlanService.setAllocation(List.of(target(beta, "100.00")), YearMonth.of(2026, 7));

    List<FiiAllocationComparisonRow> rows = compare(FiiAllocationGroupBy.TICKER);

    assertThat(rows)
        .extracting(
            FiiAllocationComparisonRow::label,
            FiiAllocationComparisonRow::actualPercent,
            FiiAllocationComparisonRow::plannedPercent)
        .containsExactly(
            tuple("ALPH11", new BigDecimal("75.00"), new BigDecimal("10.00")),
            tuple("BETA11", new BigDecimal("25.00"), new BigDecimal("90.00")));
  }
}
