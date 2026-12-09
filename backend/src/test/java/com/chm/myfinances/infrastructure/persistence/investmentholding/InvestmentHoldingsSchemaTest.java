package com.chm.myfinances.infrastructure.persistence.investmentholding;

import static org.assertj.core.api.Assertions.assertThat;

import com.chm.myfinances.testsupport.migration.AbstractSchemaTest;
import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/**
 * Proves the schema {@code V17__investment_holdings.sql} (F022, ADR 0020) leaves behind: {@code
 * investment_products} no longer carries {@code account_id}/{@code closed_date}, {@code
 * investment_holdings} is unique on {@code (product_id, account_id)}, {@code investment_snapshots}
 * unique on {@code (holding_id, date)}, and {@code investment_products.name} globally unique. The
 * test of V17's one-off product-to-holding backfill was retired (issue #89, B6).
 *
 * <p>Runs against the latest schema (see {@link AbstractSchemaTest}).
 */
class InvestmentHoldingsSchemaTest extends AbstractSchemaTest {

  @Test
  void investmentProductsNoLongerHasAccountIdOrClosedDate() throws Exception {
    assertThat(
            count(
                "SELECT count(*) FROM information_schema.columns"
                    + " WHERE table_schema = current_schema() AND table_name = 'investment_products'"
                    + " AND column_name IN ('account_id', 'closed_date')"))
        .as("account_id/closed_date should be dropped")
        .isZero();
  }

  @Test
  void investmentHoldingsUniqueProductAccountPairIsEnforced() throws Exception {
    UUID accountId = insertAccount(connection, "Broker Holdings Uniqueness Test");
    UUID productId = insertProduct(connection, "Product Holdings Uniqueness Test");
    insertHolding(connection, productId, accountId);

    assertRejected(
        () -> insertHolding(connection, productId, accountId),
        "uq_investment_holdings_product_account");
  }

  @Test
  void investmentSnapshotsUniqueHoldingDateIsEnforced() throws Exception {
    UUID accountId = insertAccount(connection, "Broker Snapshot Uniqueness Test");
    UUID productId = insertProduct(connection, "Product Snapshot Uniqueness Test");
    UUID holdingId = insertHolding(connection, productId, accountId);

    insertSnapshot(connection, UUID.randomUUID(), holdingId, "2026-05-31", "10.00");
    // A different date for the same holding, and the same date for a different holding, are fine.
    insertSnapshot(connection, UUID.randomUUID(), holdingId, "2026-06-30", "20.00");
    UUID otherProduct = insertProduct(connection, "Product Snapshot Uniqueness Test 2");
    UUID otherHolding = insertHolding(connection, otherProduct, accountId);
    insertSnapshot(connection, UUID.randomUUID(), otherHolding, "2026-05-31", "5.00");

    assertRejected(
        () -> insertSnapshot(connection, UUID.randomUUID(), holdingId, "2026-05-31", "99.00"),
        "uq_investment_snapshots_holding_date");
  }

  @Test
  void investmentProductNameIsNowGloballyUnique() throws Exception {
    insertProduct(connection, "Tesouro Selic Global Test 2029");

    assertRejected(
        () -> insertProduct(connection, "Tesouro Selic Global Test 2029"),
        "uq_investment_products_name");
  }

  private static UUID insertAccount(Connection connection, String name) throws SQLException {
    UUID id = UUID.randomUUID();
    try (PreparedStatement statement =
        connection.prepareStatement(
            "INSERT INTO accounts (id, name, institution_id, type, opening_balance,"
                + " opening_balance_date, created_at, last_modified_at)"
                + " VALUES (?, ?, (SELECT id FROM institutions WHERE built_in), 'INVESTMENT', NULL,"
                + " NULL, now(), now())")) {
      statement.setObject(1, id);
      statement.setString(2, name);
      statement.executeUpdate();
    }
    return id;
  }

  /** Post-migration insert (V17 schema): {@code investment_products} is pure taxonomy. */
  private static UUID insertProduct(Connection connection, String name) throws SQLException {
    UUID id = UUID.randomUUID();
    try (PreparedStatement statement =
        connection.prepareStatement(
            "INSERT INTO investment_products (id, investment_category_id, name, created_at,"
                + " last_modified_at) VALUES (?, (SELECT id FROM investment_categories WHERE name ="
                + " 'Crypto'), ?, now(), now())")) {
      statement.setObject(1, id);
      statement.setString(2, name);
      statement.executeUpdate();
    }
    return id;
  }

  private static UUID insertHolding(Connection connection, UUID productId, UUID accountId)
      throws SQLException {
    UUID id = UUID.randomUUID();
    try (PreparedStatement statement =
        connection.prepareStatement(
            "INSERT INTO investment_holdings (id, product_id, account_id, created_at,"
                + " last_modified_at) VALUES (?, ?, ?, now(), now())")) {
      statement.setObject(1, id);
      statement.setObject(2, productId);
      statement.setObject(3, accountId);
      statement.executeUpdate();
    }
    return id;
  }

  /**
   * Post-migration insert (V17 schema): {@code investment_snapshots} now has {@code holding_id}.
   */
  private static void insertSnapshot(
      Connection connection, UUID id, UUID holdingId, String date, String balance)
      throws SQLException {
    try (PreparedStatement statement =
        connection.prepareStatement(
            "INSERT INTO investment_snapshots (id, holding_id, date, balance, created_at,"
                + " last_modified_at) VALUES (?, ?, CAST(? AS date), ?, now(), now())")) {
      statement.setObject(1, id);
      statement.setObject(2, holdingId);
      statement.setString(3, date);
      statement.setBigDecimal(4, new BigDecimal(balance));
      statement.executeUpdate();
    }
  }
}
