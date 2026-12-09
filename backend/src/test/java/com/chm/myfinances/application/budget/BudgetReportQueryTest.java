package com.chm.myfinances.application.budget;

import static org.assertj.core.api.Assertions.assertThat;

import com.chm.myfinances.domain.budget.BudgetVersion;
import com.chm.myfinances.testsupport.fakes.FakeBudgetRepository;
import com.chm.myfinances.testsupport.fakes.FakeBudgetVersionRepository;
import com.chm.myfinances.testsupport.fakes.FakeTransactionRepository;
import com.chm.myfinances.testsupport.mothers.BudgetMother;
import com.chm.myfinances.testsupport.mothers.BudgetVersionMother;
import com.chm.myfinances.testsupport.mothers.TransactionMother;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/**
 * Application-layer tests for {@link BudgetReportQuery} (F006 spec's {@code GET
 * /api/budgets/report}), written first (ADR 0004) against hand-written fakes - plain JUnit, no
 * Spring context. Covers plan.md's "correct cap resolved per month, actual summed across accounts".
 */
class BudgetReportQueryTest {

  private final FakeBudgetRepository budgetRepository = new FakeBudgetRepository();
  private final FakeBudgetVersionRepository budgetVersionRepository =
      new FakeBudgetVersionRepository();
  private final FakeTransactionRepository transactionRepository = new FakeTransactionRepository();
  private final BudgetCapQuery budgetCapQuery = new BudgetCapQuery(budgetVersionRepository);
  private final BudgetReportQuery reportQuery =
      new BudgetReportQuery(budgetRepository, budgetCapQuery, transactionRepository);

  private final UUID groceriesCategoryId = UUID.randomUUID();
  private final UUID diningCategoryId = UUID.randomUUID();
  private final UUID accountOneId = UUID.randomUUID();
  private final UUID accountTwoId = UUID.randomUUID();
  private final UUID paymentMethodId = UUID.randomUUID();

  @Test
  void resolvesTheHistoricallyCorrectCapAndSumsActualAcrossAccounts() {
    UUID budgetId =
        budgetRepository
            .save(BudgetMother.budget().withCategoryId(groceriesCategoryId).build())
            .getId();
    budgetVersionRepository.save(
        BudgetVersionMother.version()
            .withBudgetId(budgetId)
            .withMonthlyCap(new BigDecimal("300.00"))
            .withEffectiveFrom(YearMonth.of(2026, 1))
            .build());
    budgetVersionRepository.save(
        BudgetVersionMother.version()
            .withBudgetId(budgetId)
            .withMonthlyCap(new BigDecimal("400.00"))
            .withEffectiveFrom(YearMonth.of(2026, 3))
            .build());

    expenseTransaction(groceriesCategoryId, accountOneId, LocalDate.of(2026, 3, 5), "50.00");
    expenseTransaction(groceriesCategoryId, accountTwoId, LocalDate.of(2026, 3, 20), "25.00");
    // Outside the target month/category - must not be counted.
    expenseTransaction(groceriesCategoryId, accountOneId, LocalDate.of(2026, 2, 10), "999.00");
    expenseTransaction(diningCategoryId, accountOneId, LocalDate.of(2026, 3, 10), "999.00");

    List<BudgetReportLine> report = reportQuery.forMonth(YearMonth.of(2026, 3));

    assertThat(report).hasSize(1);
    BudgetReportLine line = report.get(0);
    assertThat(line.categoryId()).isEqualTo(groceriesCategoryId);
    assertThat(line.cap()).isEqualByComparingTo("400.00");
    assertThat(line.actual()).isEqualByComparingTo("75.00");
  }

  @Test
  void usesThePriorMonthsCapWhenNoNewVersionExistsYetForTheTargetMonth() {
    UUID budgetId =
        budgetRepository
            .save(BudgetMother.budget().withCategoryId(groceriesCategoryId).build())
            .getId();
    budgetVersionRepository.save(
        BudgetVersionMother.version()
            .withBudgetId(budgetId)
            .withMonthlyCap(new BigDecimal("300.00"))
            .withEffectiveFrom(YearMonth.of(2026, 1))
            .build());

    List<BudgetReportLine> report = reportQuery.forMonth(YearMonth.of(2026, 6));

    assertThat(report.get(0).cap()).isEqualByComparingTo("300.00");
  }

  @Test
  void capIsNullWhenNoVersionIsEffectiveYetForTheTargetMonth() {
    UUID budgetId =
        budgetRepository
            .save(BudgetMother.budget().withCategoryId(groceriesCategoryId).build())
            .getId();
    budgetVersionRepository.save(
        BudgetVersionMother.version()
            .withBudgetId(budgetId)
            .withMonthlyCap(new BigDecimal("300.00"))
            .withEffectiveFrom(YearMonth.of(2026, 6))
            .build());

    List<BudgetReportLine> report = reportQuery.forMonth(YearMonth.of(2026, 1));

    assertThat(report.get(0).cap()).isNull();
  }

  @Test
  void actualIsZeroWhenThereAreNoTransactionsForTheMonth() {
    UUID budgetId =
        budgetRepository
            .save(BudgetMother.budget().withCategoryId(groceriesCategoryId).build())
            .getId();
    budgetVersionRepository.save(
        BudgetVersionMother.version()
            .withBudgetId(budgetId)
            .withMonthlyCap(new BigDecimal("300.00"))
            .withEffectiveFrom(YearMonth.of(2026, 1))
            .build());

    List<BudgetReportLine> report = reportQuery.forMonth(YearMonth.of(2026, 3));

    assertThat(report.get(0).actual()).isEqualByComparingTo("0.00");
  }

  @Test
  void reportHasOneLinePerBudgetedCategoryOnly() {
    budgetRepository.save(BudgetMother.budget().withCategoryId(groceriesCategoryId).build());
    budgetRepository.save(BudgetMother.budget().withCategoryId(diningCategoryId).build());

    List<BudgetReportLine> report = reportQuery.forMonth(YearMonth.of(2026, 3));

    assertThat(report)
        .extracting(BudgetReportLine::categoryId)
        .containsExactlyInAnyOrder(groceriesCategoryId, diningCategoryId);
  }

  @Test
  void omitsTheLineOnceTheBudgetIsStoppedButKeepsPastMonths() {
    UUID budgetId =
        budgetRepository
            .save(BudgetMother.budget().withCategoryId(groceriesCategoryId).build())
            .getId();
    budgetVersionRepository.save(
        BudgetVersionMother.version()
            .withBudgetId(budgetId)
            .withMonthlyCap(new BigDecimal("300.00"))
            .withEffectiveFrom(YearMonth.of(2026, 1))
            .build());
    budgetVersionRepository.save(
        BudgetVersion.tombstone(UUID.randomUUID(), budgetId, YearMonth.of(2026, 4)));

    assertThat(reportQuery.forMonth(YearMonth.of(2026, 3)))
        .singleElement()
        .satisfies(line -> assertThat(line.cap()).isEqualByComparingTo("300.00"));
    assertThat(reportQuery.forMonth(YearMonth.of(2026, 4))).isEmpty();
    assertThat(reportQuery.forMonth(YearMonth.of(2026, 12))).isEmpty();
  }

  @Test
  void aResumedBudgetIsBackInTheReportAndTheGapStaysOmitted() {
    UUID budgetId =
        budgetRepository
            .save(BudgetMother.budget().withCategoryId(groceriesCategoryId).build())
            .getId();
    budgetVersionRepository.save(
        BudgetVersionMother.version()
            .withBudgetId(budgetId)
            .withMonthlyCap(new BigDecimal("300.00"))
            .withEffectiveFrom(YearMonth.of(2026, 1))
            .build());
    budgetVersionRepository.save(
        BudgetVersion.tombstone(UUID.randomUUID(), budgetId, YearMonth.of(2026, 4)));
    budgetVersionRepository.save(
        BudgetVersionMother.version()
            .withBudgetId(budgetId)
            .withMonthlyCap(new BigDecimal("450.00"))
            .withEffectiveFrom(YearMonth.of(2026, 8))
            .build());

    assertThat(reportQuery.forMonth(YearMonth.of(2026, 6))).isEmpty();
    assertThat(reportQuery.forMonth(YearMonth.of(2026, 9)))
        .singleElement()
        .satisfies(line -> assertThat(line.cap()).isEqualByComparingTo("450.00"));
  }

  /** A budget of {@code cap} from {@code from} with {@code spent} spent in March 2026. */
  private UUID budgetWithSpend(String cap, YearMonth from, String spent) {
    UUID categoryId = UUID.randomUUID();
    UUID budgetId =
        budgetRepository.save(BudgetMother.budget().withCategoryId(categoryId).build()).getId();
    budgetVersionRepository.save(
        BudgetVersionMother.version()
            .withBudgetId(budgetId)
            .withMonthlyCap(new BigDecimal(cap))
            .withEffectiveFrom(from)
            .build());
    expenseTransaction(categoryId, accountOneId, LocalDate.of(2026, 3, 5), spent);
    return categoryId;
  }

  private static BudgetReportLine lineOf(BudgetReport report, UUID categoryId) {
    return report.lines().stream()
        .filter(line -> line.categoryId().equals(categoryId))
        .findFirst()
        .orElseThrow();
  }

  @Test
  void eachLineSaysWhatIsLeftAndWhetherItIsOverBudget() {
    YearMonth january = YearMonth.of(2026, 1);
    UUID under = budgetWithSpend("300.00", january, "120.00");
    UUID equal = budgetWithSpend("200.00", january, "200.00");
    UUID over = budgetWithSpend("100.00", january, "130.50");

    BudgetReport report = reportQuery.reportFor(YearMonth.of(2026, 3));

    assertThat(lineOf(report, under).remaining()).isEqualByComparingTo("180.00");
    assertThat(lineOf(report, under).overBudget()).isFalse();
    assertThat(lineOf(report, equal).remaining()).isEqualByComparingTo("0.00");
    assertThat(lineOf(report, equal).overBudget()).isFalse();
    assertThat(lineOf(report, over).remaining()).isEqualByComparingTo("-30.50");
    assertThat(lineOf(report, over).overBudget()).isTrue();
    assertThat(report.totals())
        .isEqualTo(
            new BudgetReportTotals(
                new BigDecimal("600.00"), new BigDecimal("450.50"), new BigDecimal("149.50")));
  }

  @Test
  void aLineWithNoCapYetHasNothingLeftAndStaysOutOfTheTotals() {
    UUID capped = budgetWithSpend("300.00", YearMonth.of(2026, 1), "50.00");
    UUID startsLater = budgetWithSpend("80.00", YearMonth.of(2026, 6), "999.00");

    BudgetReport report = reportQuery.reportFor(YearMonth.of(2026, 3));

    assertThat(lineOf(report, startsLater).cap()).isNull();
    assertThat(lineOf(report, startsLater).remaining()).isNull();
    assertThat(lineOf(report, startsLater).overBudget()).isFalse();
    assertThat(report.totals().cap()).isEqualByComparingTo("300.00");
    assertThat(report.totals().actual()).isEqualByComparingTo("50.00");
    assertThat(report.totals().remaining()).isEqualByComparingTo("250.00");
    assertThat(report.lines()).extracting(BudgetReportLine::categoryId).contains(capped);
  }

  @Test
  void theReportHasTheLinesOfForMonthAndNoStoppedBudget() {
    budgetWithSpend("300.00", YearMonth.of(2026, 1), "50.00");
    UUID stoppedBudgetId =
        budgetRepository
            .save(BudgetMother.budget().withCategoryId(diningCategoryId).build())
            .getId();
    budgetVersionRepository.save(
        BudgetVersion.tombstone(UUID.randomUUID(), stoppedBudgetId, YearMonth.of(2026, 2)));

    BudgetReport report = reportQuery.reportFor(YearMonth.of(2026, 3));

    assertThat(report.lines()).hasSize(1).isEqualTo(reportQuery.forMonth(YearMonth.of(2026, 3)));
  }

  @Test
  void theTotalsOfAMonthWithNoBudgetAreZero() {
    BigDecimal zero = new BigDecimal("0.00");

    assertThat(reportQuery.reportFor(YearMonth.of(2026, 3)).totals())
        .isEqualTo(new BudgetReportTotals(zero, zero, zero));
  }

  private void expenseTransaction(UUID categoryId, UUID accountId, LocalDate date, String amount) {
    transactionRepository.save(
        TransactionMother.expense()
            .withDate(date)
            .withAmount(new BigDecimal(amount))
            .withCategoryId(categoryId)
            .withAccountId(accountId)
            .withPaymentMethodId(paymentMethodId)
            .withDescription("Test transaction")
            .build());
  }

  private UUID budgetOf(UUID categoryId) {
    return budgetRepository.save(BudgetMother.budget().withCategoryId(categoryId).build()).getId();
  }

  private void cap(UUID budgetId, String amount, YearMonth from) {
    budgetVersionRepository.save(
        BudgetVersionMother.version()
            .withBudgetId(budgetId)
            .withMonthlyCap(new BigDecimal(amount))
            .withEffectiveFrom(from)
            .build());
  }

  @Test
  void aMixedMonthKeepsEveryBudgetsOwnCapSpendAndPlaceInTheList() {
    UUID versionedCategory = UUID.randomUUID();
    UUID versioned = budgetOf(versionedCategory);
    // Saved out of order: the effective one is picked by month, not by position.
    cap(versioned, "500.00", YearMonth.of(2026, 3));
    cap(versioned, "900.00", YearMonth.of(2026, 4));
    cap(versioned, "100.00", YearMonth.of(2026, 1));
    expenseTransaction(versionedCategory, accountOneId, LocalDate.of(2026, 3, 1), "1.10");
    expenseTransaction(versionedCategory, accountTwoId, LocalDate.of(2026, 3, 31), "2.20");
    expenseTransaction(versionedCategory, accountOneId, LocalDate.of(2026, 4, 1), "999.00");
    UUID noVersionCategory = UUID.randomUUID();
    budgetOf(noVersionCategory);
    expenseTransaction(noVersionCategory, accountOneId, LocalDate.of(2026, 3, 10), "3.30");
    UUID quietCategory = UUID.randomUUID();
    cap(budgetOf(quietCategory), "40.00", YearMonth.of(2026, 3));
    UUID stoppedCategory = UUID.randomUUID();
    UUID stopped = budgetOf(stoppedCategory);
    cap(stopped, "60.00", YearMonth.of(2026, 1));
    budgetVersionRepository.save(
        BudgetVersion.tombstone(UUID.randomUUID(), stopped, YearMonth.of(2026, 3)));
    expenseTransaction(stoppedCategory, accountOneId, LocalDate.of(2026, 3, 10), "4.40");

    List<BudgetReportLine> report = reportQuery.forMonth(YearMonth.of(2026, 3));

    assertThat(report)
        .extracting(BudgetReportLine::categoryId)
        .containsExactlyElementsOf(
            budgetRepository.findAll().stream()
                .map(budget -> budget.getCategoryId())
                .filter(categoryId -> !categoryId.equals(stoppedCategory))
                .toList());
    assertThat(report)
        .containsExactlyInAnyOrder(
            BudgetReportLine.of(
                versionedCategory, new BigDecimal("500.00"), new BigDecimal("3.30")),
            BudgetReportLine.of(noVersionCategory, null, new BigDecimal("3.30")),
            BudgetReportLine.of(quietCategory, new BigDecimal("40.00"), BigDecimal.ZERO));
  }
}
