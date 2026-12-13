package com.chm.myfinances.application.ledger;

import static org.assertj.core.api.Assertions.assertThat;

import com.chm.myfinances.application.recurringtemplate.RecurringOccurrenceCatchUpService;
import com.chm.myfinances.domain.account.AccountRepository;
import com.chm.myfinances.domain.category.CategoryRepository;
import com.chm.myfinances.domain.category.CategoryType;
import com.chm.myfinances.domain.institution.InstitutionRepository;
import com.chm.myfinances.domain.recurringtemplate.RecurringTemplate;
import com.chm.myfinances.domain.recurringtemplate.RecurringTemplateRepository;
import com.chm.myfinances.domain.recurringtemplate.RecurringTemplateVersion;
import com.chm.myfinances.domain.recurringtemplate.RecurringTemplateVersionRepository;
import com.chm.myfinances.testsupport.DatabaseIntegrationTest;
import com.chm.myfinances.testsupport.MutableClock;
import com.chm.myfinances.testsupport.StatementCount;
import com.chm.myfinances.testsupport.mothers.TaxonomySeeder;
import com.chm.myfinances.testsupport.mothers.TestFixtures;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * F043: a month with its Recurring section costs the same statements however many templates it has.
 * Catch-up is per active template by design, so it is measured alone and subtracted.
 */
@DatabaseIntegrationTest
class LedgerRecurringStatementCountTest {

  private static final YearMonth MONTH = YearMonth.of(2011, 1);
  private static final int MAX_STATEMENTS = 12;

  @Autowired private LedgerQuery ledgerQuery;
  @Autowired private LedgerRecurringSectionQuery sectionQuery;
  @Autowired private RecurringOccurrenceCatchUpService catchUpService;
  @Autowired private RecurringTemplateRepository templateRepository;
  @Autowired private RecurringTemplateVersionRepository versionRepository;
  @Autowired private AccountRepository accountRepository;
  @Autowired private InstitutionRepository institutionRepository;
  @Autowired private CategoryRepository categoryRepository;
  @Autowired private JdbcTemplate jdbcTemplate;
  @Autowired private EntityManager entityManager;
  @Autowired private MutableClock testClock;

  private UUID accountId;
  private UUID categoryId;
  private UUID paymentMethodId;

  @AfterEach
  void resetClock() {
    testClock.reset();
  }

  @Test
  void theSectionReadsTheSameNumberOfStatementsForTwoTemplatesAndForTwenty() {
    ZoneId zone = ZoneId.of("America/Sao_Paulo");
    testClock.set(MONTH.atDay(15).atStartOfDay(zone).toInstant(), zone);
    accountId =
        TestFixtures.checkingAccount(accountRepository, institutionRepository, "Recurring count")
            .getId();
    categoryId =
        TestFixtures.category(categoryRepository, "Recurring count", CategoryType.EXPENSE).getId();
    paymentMethodId = TaxonomySeeder.paymentMethod(jdbcTemplate, "Recurring count method").getId();
    // Day 5 has passed (pending), day 20 has not (upcoming); each also has a confirmed row.
    addTemplate(5);
    addTemplate(20);

    long two = statementsOfTheSection();
    for (int i = 0; i < 9; i++) {
      addTemplate(5);
      addTemplate(20);
    }
    long twenty = statementsOfTheSection();

    LedgerRecurringSection section = sectionQuery.section(MONTH, filter());
    assertThat(section.pending()).hasSize(10);
    assertThat(section.upcoming()).hasSize(10);
    assertThat(ledgerQuery.find(filter(), true).recurringConfirmed()).hasSize(20);
    assertThat(two).isBetween(1L, (long) MAX_STATEMENTS);
    assertThat(twenty).isEqualTo(two);
  }

  private void addTemplate(int dayOfMonth) {
    RecurringTemplate template =
        templateRepository.save(
            RecurringTemplate.create(UUID.randomUUID(), categoryId, accountId, "Count"));
    RecurringTemplateVersion version =
        versionRepository.save(
            RecurringTemplateVersion.create(
                UUID.randomUUID(), template.getId(), BigDecimal.ONE, dayOfMonth, MONTH));
    entityManager.flush();
    jdbcTemplate.update(
        "insert into transactions (id, date, amount, category_id, type, account_id,"
            + " payment_method_id, recurring_template_version_id, description, created_at,"
            + " last_modified_at)"
            + " values (gen_random_uuid(), ?, 1.00, ?, 'EXPENSE', ?, ?, ?, 'Count', now(), now())",
        LocalDate.of(2011, 1, 2),
        categoryId,
        accountId,
        paymentMethodId,
        version.getId());
  }

  private LedgerFilter filter() {
    return new LedgerFilter(
        MONTH.atDay(1), MONTH.atEndOfMonth(), null, Set.of(accountId), null, null, null);
  }

  private long statementsOfTheSection() {
    catchUpService.runCatchUp();
    entityManager.flush();
    entityManager.clear();
    long catchUpAlone = StatementCount.of(entityManager, catchUpService::runCatchUp);
    entityManager.clear();
    long all =
        StatementCount.of(
            entityManager,
            () -> {
              sectionQuery.section(MONTH, filter());
              ledgerQuery.find(filter(), true);
            });
    return all - catchUpAlone;
  }
}
