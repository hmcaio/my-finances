package com.chm.myfinances.application.budget;

import static com.chm.myfinances.testsupport.Decimals.bd;
import static org.assertj.core.api.Assertions.assertThat;

import com.chm.myfinances.domain.account.AccountRepository;
import com.chm.myfinances.domain.budget.Budget;
import com.chm.myfinances.domain.budget.BudgetRepository;
import com.chm.myfinances.domain.budget.BudgetVersion;
import com.chm.myfinances.domain.budget.BudgetVersionRepository;
import com.chm.myfinances.domain.category.CategoryRepository;
import com.chm.myfinances.domain.category.CategoryType;
import com.chm.myfinances.domain.institution.InstitutionRepository;
import com.chm.myfinances.domain.transaction.TransactionRepository;
import com.chm.myfinances.testsupport.DatabaseIntegrationTest;
import com.chm.myfinances.testsupport.StatementCount;
import com.chm.myfinances.testsupport.mothers.TaxonomySeeder;
import com.chm.myfinances.testsupport.mothers.TestFixtures;
import com.chm.myfinances.testsupport.mothers.TransactionMother;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

/** Issue #362: the budget report costs the same for one budget as for many. */
@DatabaseIntegrationTest
class BudgetReportStatementCountTest {

  private static final YearMonth MARCH = YearMonth.of(2026, 3);

  @Autowired private BudgetReportQuery reportQuery;
  @Autowired private BudgetRepository budgetRepository;
  @Autowired private BudgetVersionRepository versionRepository;
  @Autowired private TransactionRepository transactionRepository;
  @Autowired private CategoryRepository categoryRepository;
  @Autowired private AccountRepository accountRepository;
  @Autowired private InstitutionRepository institutionRepository;
  @Autowired private JdbcTemplate jdbcTemplate;
  @Autowired private EntityManager entityManager;

  private UUID accountId;
  private UUID paymentMethodId;
  private int sequence;

  @BeforeEach
  void setUp() {
    accountId =
        TestFixtures.checkingAccount(accountRepository, institutionRepository, "Budget Count Test")
            .getId();
    paymentMethodId = TaxonomySeeder.paymentMethod(jdbcTemplate, "Budget Count Test").getId();
  }

  private UUID category() {
    return TestFixtures.category(
            categoryRepository, "Budget Count " + ++sequence + " Test", CategoryType.EXPENSE)
        .getId();
  }

  private UUID budget(UUID categoryId) {
    return budgetRepository.save(Budget.create(UUID.randomUUID(), categoryId)).getId();
  }

  private void cap(UUID budgetId, String amount, YearMonth from) {
    versionRepository.save(BudgetVersion.create(UUID.randomUUID(), budgetId, bd(amount), from));
  }

  private void spend(UUID categoryId, LocalDate date, String amount) {
    transactionRepository.save(
        TransactionMother.expense()
            .withDate(date)
            .withAmount(bd(amount))
            .withCategoryId(categoryId)
            .withAccountId(accountId)
            .withPaymentMethodId(paymentMethodId)
            .build());
  }

  private long statements() {
    entityManager.flush();
    entityManager.clear();
    return StatementCount.of(entityManager, () -> reportQuery.reportFor(MARCH));
  }

  @Test
  void theReportRunsTheSameStatementsForOneBudgetAndForMany() {
    UUID first = category();
    cap(budget(first), "100.00", YearMonth.of(2026, 1));
    spend(first, LocalDate.of(2026, 3, 2), "5.00");
    long small = statements();

    for (int i = 0; i < 12; i++) {
      UUID categoryId = category();
      UUID budgetId = budget(categoryId);
      cap(budgetId, "10.00", YearMonth.of(2026, 1));
      cap(budgetId, "20.00", YearMonth.of(2026, 2));
      spend(categoryId, LocalDate.of(2026, 3, 3), "1.00");
    }
    long large = statements();

    assertThat(large).isEqualTo(small);
    assertThat(small).isLessThanOrEqualTo(3);
  }

  @Test
  void theReportReadsEachBudgetsOwnCapAndTheMonthsSpendFromTheDatabase() {
    UUID versionedCategory = category();
    UUID versioned = budget(versionedCategory);
    cap(versioned, "500.00", YearMonth.of(2026, 3));
    cap(versioned, "900.00", YearMonth.of(2026, 4));
    cap(versioned, "100.00", YearMonth.of(2026, 1));
    spend(versionedCategory, LocalDate.of(2026, 2, 28), "999.00");
    spend(versionedCategory, LocalDate.of(2026, 3, 1), "1.10");
    spend(versionedCategory, LocalDate.of(2026, 3, 31), "2.20");
    spend(versionedCategory, LocalDate.of(2026, 4, 1), "999.00");
    UUID noVersionCategory = category();
    budget(noVersionCategory);
    UUID futureCategory = category();
    cap(budget(futureCategory), "70.00", YearMonth.of(2026, 6));
    spend(futureCategory, LocalDate.of(2026, 3, 15), "3.00");
    UUID stoppedCategory = category();
    UUID stopped = budget(stoppedCategory);
    cap(stopped, "60.00", YearMonth.of(2026, 1));
    versionRepository.save(BudgetVersion.tombstone(UUID.randomUUID(), stopped, MARCH));
    spend(stoppedCategory, LocalDate.of(2026, 3, 10), "4.40");
    entityManager.flush();
    entityManager.clear();

    List<UUID> own = List.of(versionedCategory, noVersionCategory, futureCategory, stoppedCategory);
    List<BudgetReportLine> lines =
        reportQuery.forMonth(MARCH).stream()
            .filter(line -> own.contains(line.categoryId()))
            .toList();

    // Exact scales: no spend is a plain 0, as the database's coalesce gives it.
    assertThat(lines)
        .containsExactlyInAnyOrder(
            BudgetReportLine.of(versionedCategory, bd("500.00"), bd("3.30")),
            BudgetReportLine.of(noVersionCategory, null, BigDecimal.ZERO),
            BudgetReportLine.of(futureCategory, null, bd("3.00")));
    assertThat(lines)
        .extracting(BudgetReportLine::categoryId)
        .containsExactlyElementsOf(
            budgetRepository.findAll().stream()
                .map(Budget::getCategoryId)
                .filter(id -> own.contains(id) && !id.equals(stoppedCategory))
                .toList());
  }
}
