package com.chm.myfinances.application.account;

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
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

/** F045: the group totals cost the same for one cash account as for many with ledger rows. */
@DatabaseIntegrationTest
class AccountGroupTotalsStatementCountTest {

  /** Not tighter: an investment account left by another test adds a holding lookup. */
  private static final int MAX_STATEMENTS = 20;

  @Autowired private AccountGroupTotalsQuery totalsQuery;
  @Autowired private AccountRepository accountRepository;
  @Autowired private InstitutionRepository institutionRepository;
  @Autowired private CategoryRepository categoryRepository;
  @Autowired private JdbcTemplate jdbcTemplate;
  @Autowired private EntityManager entityManager;

  @Test
  void totalsReadsTheSameNumberOfStatementsWhateverTheAccountsAndRows() {
    UUID categoryId =
        TestFixtures.category(categoryRepository, "Group totals Test", CategoryType.EXPENSE)
            .getId();
    UUID paymentMethodId =
        TaxonomySeeder.paymentMethod(jdbcTemplate, "Group totals Method Test").getId();
    seedAccounts(0, 1, categoryId, paymentMethodId);
    long small = statements();

    seedAccounts(1, 20, categoryId, paymentMethodId);
    long large = statements();

    assertThat(small).isLessThanOrEqualTo(MAX_STATEMENTS);
    assertThat(large).isEqualTo(small);
  }

  private void seedAccounts(int first, int count, UUID categoryId, UUID paymentMethodId) {
    for (int i = first; i < first + count; i++) {
      UUID accountId =
          TestFixtures.checkingAccount(
                  accountRepository, institutionRepository, "Group totals " + i + " Test")
              .getId();
      entityManager.flush();
      jdbcTemplate.update(
          "insert into transactions (id, date, amount, category_id, type, account_id,"
              + " payment_method_id, description, created_at, last_modified_at)"
              + " values (gen_random_uuid(), current_date, 1.00, ?, 'EXPENSE', ?, ?, 'Group',"
              + " now(), now())",
          categoryId,
          accountId,
          paymentMethodId);
    }
  }

  private long statements() {
    entityManager.flush();
    entityManager.clear();
    return StatementCount.of(entityManager, () -> totalsQuery.totals(false));
  }
}
