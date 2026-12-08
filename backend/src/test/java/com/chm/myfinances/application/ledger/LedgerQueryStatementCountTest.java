package com.chm.myfinances.application.ledger;

import static org.assertj.core.api.Assertions.assertThat;

import com.chm.myfinances.domain.account.AccountRepository;
import com.chm.myfinances.domain.category.CategoryRepository;
import com.chm.myfinances.domain.category.CategoryType;
import com.chm.myfinances.domain.institution.InstitutionRepository;
import com.chm.myfinances.testsupport.DatabaseIntegrationTest;
import com.chm.myfinances.testsupport.StatementCount;
import com.chm.myfinances.testsupport.mothers.TaxonomySeeder;
import com.chm.myfinances.testsupport.mothers.TestFixtures;
import jakarta.persistence.EntityManager;
import java.time.LocalDate;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

/** F045: the day totals are one grouped aggregate, not a query per day. */
@DatabaseIntegrationTest
class LedgerQueryStatementCountTest {

  private static final LocalDate FROM = LocalDate.of(2012, 1, 1);
  private static final int MAX_STATEMENTS = 8;

  @Autowired private LedgerQuery ledgerQuery;
  @Autowired private AccountRepository accountRepository;
  @Autowired private InstitutionRepository institutionRepository;
  @Autowired private CategoryRepository categoryRepository;
  @Autowired private JdbcTemplate jdbcTemplate;
  @Autowired private EntityManager entityManager;

  @Test
  void findReadsTheSameNumberOfStatementsForOneDayAndForThirty() {
    UUID accountId =
        TestFixtures.checkingAccount(accountRepository, institutionRepository, "Day totals Test")
            .getId();
    UUID categoryId =
        TestFixtures.category(categoryRepository, "Day totals Test", CategoryType.EXPENSE).getId();
    UUID paymentMethodId =
        TaxonomySeeder.paymentMethod(jdbcTemplate, "Day totals Method Test").getId();
    entityManager.flush();
    for (int day = 0; day < 30; day++) {
      jdbcTemplate.update(
          "insert into transactions (id, date, amount, category_id, type, account_id,"
              + " payment_method_id, description, created_at, last_modified_at)"
              + " values (gen_random_uuid(), ?, 1.00, ?, 'EXPENSE', ?, ?, 'Days', now(), now())",
          FROM.plusDays(day),
          categoryId,
          accountId,
          paymentMethodId);
    }
    entityManager.clear();

    long oneDay = statementsFor(FROM);
    long thirtyDays = statementsFor(FROM.plusDays(29));

    assertThat(ledgerQuery.find(until(FROM.plusDays(29))).dayTotals()).hasSize(30);
    assertThat(oneDay).isLessThanOrEqualTo(MAX_STATEMENTS);
    assertThat(thirtyDays).isEqualTo(oneDay);
  }

  private static LedgerFilter until(LocalDate to) {
    return new LedgerFilter(FROM, to, null, null, null, null, null);
  }

  private long statementsFor(LocalDate to) {
    entityManager.clear();
    return StatementCount.of(entityManager, () -> ledgerQuery.find(until(to)));
  }
}
