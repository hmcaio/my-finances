package com.chm.myfinances.application.investmentreport;

import static com.chm.myfinances.testsupport.Decimals.bd;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

import com.chm.myfinances.application.allocationplan.AllocationPlanService;
import com.chm.myfinances.application.investmentproduct.InvestmentProductStatus;
import com.chm.myfinances.domain.allocationplan.AllocationPlanEntry;
import com.chm.myfinances.testsupport.DatabaseIntegrationTest;
import com.chm.myfinances.testsupport.StatementCount;
import com.chm.myfinances.testsupport.mothers.InvestmentSeeder;
import jakarta.persistence.EntityManager;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.BeanFactory;
import org.springframework.beans.factory.annotation.Autowired;

/**
 * Issue #362: the FII comparison, and the portfolio and planned allocation it is built from, cost
 * the same whatever the number of products, holdings, plan entries and plan versions.
 */
@DatabaseIntegrationTest
class FiiAllocationStatementCountTest {

  private static final YearMonth MARCH = YearMonth.of(2026, 3);

  @Autowired private FiiAllocationComparisonQuery comparisonQuery;
  @Autowired private FiiAllocationQuery allocationQuery;
  @Autowired private FiiPortfolioQuery portfolioQuery;
  @Autowired private AllocationPlanService planService;
  @Autowired private BeanFactory beans;
  @Autowired private EntityManager entityManager;

  private InvestmentSeeder seeder;
  private final List<UUID> products = new ArrayList<>();

  @BeforeEach
  void setUp() {
    seeder = new InvestmentSeeder(beans, "FII Count Test");
  }

  private UUID product(int holdings) {
    UUID productId = seeder.fii("COUN11");
    for (int i = 0; i < holdings; i++) {
      seeder.holdingWithHistory(productId);
    }
    products.add(productId);
    return productId;
  }

  /** A plan effective from {@code from} splitting 100 evenly-ish over every product so far. */
  private void plan(YearMonth from) {
    List<AllocationPlanEntry> entries = new ArrayList<>();
    for (int i = 1; i < products.size(); i++) {
      entries.add(new AllocationPlanEntry(products.get(i), bd("1.00")));
    }
    entries.add(
        new AllocationPlanEntry(products.get(0), bd("100.00").subtract(bd("" + entries.size()))));
    planService.setAllocation(entries, from);
  }

  private void muchMore() {
    for (int i = 0; i < 8; i++) {
      product(2);
    }
    for (int month = 1; month <= 3; month++) {
      plan(YearMonth.of(2026, month));
    }
  }

  private long statements(Runnable read) {
    entityManager.flush();
    entityManager.clear();
    return StatementCount.of(entityManager, read);
  }

  private void assertConstant(Runnable read, int ceiling) {
    product(1);
    plan(YearMonth.of(2025, 12));
    long small = statements(read);

    muchMore();
    long large = statements(read);

    assertThat(large).isEqualTo(small);
    assertThat(small).isLessThanOrEqualTo(ceiling);
  }

  @Test
  void theComparisonByTickerRunsTheSameStatements() {
    assertConstant(() -> comparisonQuery.compare(FiiAllocationGroupBy.TICKER, MARCH), 12);
  }

  @Test
  void theComparisonBySegmentRunsTheSameStatements() {
    assertConstant(() -> comparisonQuery.compare(FiiAllocationGroupBy.SEGMENT, MARCH), 14);
  }

  private Runnable planned(FiiAllocationGroupBy groupBy) {
    return () -> allocationQuery.allocation(FiiAllocationBasis.PLANNED, groupBy, MARCH);
  }

  @Test
  void thePlannedAllocationByTickerRunsTheSameStatements() {
    assertConstant(planned(FiiAllocationGroupBy.TICKER), 5);
  }

  @Test
  void thePlannedAllocationBySegmentRunsTheSameStatements() {
    assertConstant(planned(FiiAllocationGroupBy.SEGMENT), 6);
  }

  /** As of today, so the snapshot-freshness flag is computed too. */
  @Test
  void thePortfolioRunsTheSameStatements() {
    assertConstant(
        () -> portfolioQuery.portfolio(InvestmentProductStatus.ALL, LocalDate.now()), 12);
  }

  @Test
  void theComparisonReadFromTheDatabaseUsesEachProductsHoldingsAndTheMonthsPlan() {
    UUID twice = product(2);
    UUID once = product(1);
    planService.setAllocation(
        List.of(new AllocationPlanEntry(once, bd("100.00"))), YearMonth.of(2026, 1));
    planService.setAllocation(
        List.of(
            new AllocationPlanEntry(twice, bd("40.00")),
            new AllocationPlanEntry(once, bd("60.00"))),
        YearMonth.of(2026, 3));
    planService.setAllocation(
        List.of(new AllocationPlanEntry(twice, bd("100.00"))), YearMonth.of(2026, 4));
    entityManager.flush();
    entityManager.clear();

    assertThat(comparisonQuery.compare(FiiAllocationGroupBy.TICKER, MARCH))
        .filteredOn(row -> products.contains(row.key()))
        .extracting(
            FiiAllocationComparisonRow::key,
            row -> row.plannedPercent().stripTrailingZeros().toPlainString())
        .containsExactly(tuple(twice, "40"), tuple(once, "60"));
    assertThat(portfolioQuery.portfolio(InvestmentProductStatus.ALL, MARCH.atEndOfMonth()))
        .filteredOn(row -> row.productId().equals(twice))
        .singleElement()
        .satisfies(
            row -> {
              assertThat(row.cotasHeld()).isEqualByComparingTo("24");
              assertThat(row.amountContributed()).isEqualByComparingTo("300.00");
              assertThat(row.currentValue()).isEqualByComparingTo("300.00");
              assertThat(row.latestSnapshotDate()).isEqualTo(LocalDate.of(2026, 2, 28));
            });
  }
}
