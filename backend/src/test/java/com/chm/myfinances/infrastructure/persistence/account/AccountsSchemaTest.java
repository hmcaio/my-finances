package com.chm.myfinances.infrastructure.persistence.account;

import com.chm.myfinances.testsupport.migration.AbstractSchemaTest;
import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/**
 * Proves the {@code accounts} CHECKs {@code V13__investment_accounts_products_taxonomy.sql} (F008)
 * adds: an {@code INVESTMENT} row carries no opening values, every other type carries both, and an
 * unknown type is refused. Runs against the latest schema (see {@link AbstractSchemaTest}).
 */
class AccountsSchemaTest extends AbstractSchemaTest {

  @Test
  void theOpeningValuesFollowTheAccountType() throws Exception {
    // Accepted: an INVESTMENT row with neither value, every other type with both.
    insertAccount(connection, "INVESTMENT", null, null);
    insertAccount(connection, "CASH_WALLET", "1.00", "2026-01-01");

    // Rejected: an INVESTMENT row carrying either or both values.
    assertRejected(
        () -> insertAccount(connection, "INVESTMENT", "1.00", "2026-01-01"),
        "chk_accounts_opening_values_by_type");
    assertRejected(
        () -> insertAccount(connection, "INVESTMENT", "1.00", null),
        "chk_accounts_opening_values_by_type");
    assertRejected(
        () -> insertAccount(connection, "INVESTMENT", null, "2026-01-01"),
        "chk_accounts_opening_values_by_type");

    // Rejected: a non-INVESTMENT row missing either or both values.
    assertRejected(
        () -> insertAccount(connection, "CHECKING", null, null),
        "chk_accounts_opening_values_by_type");
    assertRejected(
        () -> insertAccount(connection, "SAVINGS", "1.00", null),
        "chk_accounts_opening_values_by_type");
    assertRejected(
        () -> insertAccount(connection, "CREDIT_CARD", null, "2026-01-01"),
        "chk_accounts_opening_values_by_type");
  }

  @Test
  void anUnknownTypeIsRefused() throws Exception {
    assertRejected(
        () -> insertAccount(connection, "PENSION", "1.00", "2026-01-01"), "chk_accounts_type");
  }

  private static void insertAccount(
      Connection connection, String type, String openingBalance, String openingDate)
      throws SQLException {
    UUID id = UUID.randomUUID();
    try (PreparedStatement statement =
        connection.prepareStatement(
            "INSERT INTO accounts (id, name, institution_id, type, opening_balance,"
                + " opening_balance_date, created_at, last_modified_at)"
                + " VALUES (?, ?, (SELECT id FROM institutions WHERE built_in), ?, ?,"
                + " CAST(? AS date), now(), now())")) {
      statement.setObject(1, id);
      statement.setString(2, "Account Schema Test " + id);
      statement.setString(3, type);
      statement.setBigDecimal(4, openingBalance == null ? null : new BigDecimal(openingBalance));
      statement.setString(5, openingDate);
      statement.executeUpdate();
    }
  }
}
