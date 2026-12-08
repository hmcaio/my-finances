package com.chm.myfinances.infrastructure.persistence.investmentsnapshot;

import com.chm.myfinances.testsupport.migration.AbstractSchemaTest;
import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/**
 * Proves {@code chk_investment_snapshots_balance_non_negative} ({@code
 * V15__investment_snapshots_and_trades.sql}, F009). The per-holding date uniqueness V17 put in
 * place of V15's per-product one is {@code InvestmentHoldingsMigrationTest}'s. Runs against the
 * latest schema (see {@link AbstractSchemaTest}).
 */
class InvestmentSnapshotsSchemaTest extends AbstractSchemaTest {

  @Test
  void aBalanceIsZeroOrPositive() throws Exception {
    UUID holdingId = insertHolding(connection);

    insertSnapshot(connection, holdingId, "2026-03-31", "0.00");
    insertSnapshot(connection, holdingId, "2026-04-30", "5.00");

    assertRejected(
        () -> insertSnapshot(connection, holdingId, "2026-05-31", "-0.01"),
        "chk_investment_snapshots_balance_non_negative");
  }

  private static UUID insertHolding(Connection connection) throws SQLException {
    UUID accountId = UUID.randomUUID();
    try (PreparedStatement statement =
        connection.prepareStatement(
            "INSERT INTO accounts (id, name, institution_id, type, created_at, last_modified_at)"
                + " VALUES (?, ?, (SELECT id FROM institutions WHERE built_in), 'INVESTMENT',"
                + " now(), now())")) {
      statement.setObject(1, accountId);
      statement.setString(2, "Broker Snapshot Schema Test " + accountId);
      statement.executeUpdate();
    }
    UUID productId = UUID.randomUUID();
    try (PreparedStatement statement =
        connection.prepareStatement(
            "INSERT INTO investment_products (id, investment_category_id, name, created_at,"
                + " last_modified_at) VALUES (?, (SELECT id FROM investment_categories WHERE name ="
                + " 'Crypto'), ?, now(), now())")) {
      statement.setObject(1, productId);
      statement.setString(2, "Product Snapshot Schema Test " + productId);
      statement.executeUpdate();
    }
    UUID holdingId = UUID.randomUUID();
    try (PreparedStatement statement =
        connection.prepareStatement(
            "INSERT INTO investment_holdings (id, product_id, account_id, created_at,"
                + " last_modified_at) VALUES (?, ?, ?, now(), now())")) {
      statement.setObject(1, holdingId);
      statement.setObject(2, productId);
      statement.setObject(3, accountId);
      statement.executeUpdate();
    }
    return holdingId;
  }

  private static void insertSnapshot(
      Connection connection, UUID holdingId, String date, String balance) throws SQLException {
    try (PreparedStatement statement =
        connection.prepareStatement(
            "INSERT INTO investment_snapshots (id, holding_id, date, balance, created_at,"
                + " last_modified_at) VALUES (?, ?, CAST(? AS date), ?, now(), now())")) {
      statement.setObject(1, UUID.randomUUID());
      statement.setObject(2, holdingId);
      statement.setString(3, date);
      statement.setBigDecimal(4, new BigDecimal(balance));
      statement.executeUpdate();
    }
  }
}
