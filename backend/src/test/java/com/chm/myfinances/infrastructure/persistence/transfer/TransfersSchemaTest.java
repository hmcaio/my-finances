package com.chm.myfinances.infrastructure.persistence.transfer;

import com.chm.myfinances.testsupport.migration.AbstractSchemaTest;
import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.time.LocalDate;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/**
 * Proves {@code chk_transfers_taxes_non_negative} ({@code
 * V15__investment_snapshots_and_trades.sql}, F009), the one {@code transfers} trade CHECK {@code
 * V21__trade_confirmations.sql} kept. Runs against the latest schema (see {@link
 * AbstractSchemaTest}).
 */
class TransfersSchemaTest extends AbstractSchemaTest {

  @Test
  void taxesAreNullZeroOrPositive() throws Exception {
    UUID from = insertAccount(connection, "CHECKING", "100.00");
    UUID to = insertAccount(connection, "INVESTMENT", null);

    insertTransfer(connection, from, to, null);
    insertTransfer(connection, from, to, "0.00");
    insertTransfer(connection, from, to, "5.00");

    assertRejected(
        () -> insertTransfer(connection, from, to, "-0.01"), "chk_transfers_taxes_non_negative");
  }

  private static UUID insertAccount(Connection connection, String type, String openingBalance)
      throws SQLException {
    UUID id = UUID.randomUUID();
    try (PreparedStatement statement =
        connection.prepareStatement(
            "INSERT INTO accounts (id, name, institution_id, type, opening_balance,"
                + " opening_balance_date, created_at, last_modified_at)"
                + " VALUES (?, ?, (SELECT id FROM institutions WHERE built_in), ?, ?, ?, now(),"
                + " now())")) {
      statement.setObject(1, id);
      statement.setString(2, "Transfer Schema Test " + id);
      statement.setString(3, type);
      statement.setBigDecimal(4, openingBalance == null ? null : new BigDecimal(openingBalance));
      statement.setObject(5, openingBalance == null ? null : LocalDate.of(2026, 1, 1));
      statement.executeUpdate();
    }
    return id;
  }

  private static void insertTransfer(Connection connection, UUID from, UUID to, String taxes)
      throws SQLException {
    try (PreparedStatement statement =
        connection.prepareStatement(
            "INSERT INTO transfers (id, date, from_account_id, to_account_id, amount, description,"
                + " taxes, created_at, last_modified_at)"
                + " VALUES (?, DATE '2026-03-01', ?, ?, 10.00, 'Trade', ?, now(), now())")) {
      statement.setObject(1, UUID.randomUUID());
      statement.setObject(2, from);
      statement.setObject(3, to);
      statement.setBigDecimal(4, taxes == null ? null : new BigDecimal(taxes));
      statement.executeUpdate();
    }
  }
}
