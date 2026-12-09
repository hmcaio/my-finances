package com.chm.myfinances.infrastructure.persistence.budget;

import com.chm.myfinances.testsupport.migration.AbstractSchemaTest;
import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/**
 * Proves {@code V16__budget_version_tombstone.sql} (issue #61): {@code monthly_cap} is nullable
 * (the tombstone) and the replaced {@code CHECK} still rejects a zero or negative cap. The one-off
 * "an existing version keeps its cap" backfill test was retired (issue #89, B6).
 *
 * <p>Runs against the latest schema (see {@link AbstractSchemaTest}).
 */
class BudgetVersionsSchemaTest extends AbstractSchemaTest {

  @Test
  void theCheckAcceptsANullOrPositiveCapAndRejectsZeroOrNegative() throws Exception {
    UUID budgetId = insertBudget(connection);

    insertVersion(connection, UUID.randomUUID(), budgetId, "2026-01-01", null);
    insertVersion(connection, UUID.randomUUID(), budgetId, "2026-02-01", "0.01");

    assertRejected(
        () -> insertVersion(connection, UUID.randomUUID(), budgetId, "2026-03-01", "0.00"),
        "chk_budget_versions_monthly_cap_positive");
    assertRejected(
        () -> insertVersion(connection, UUID.randomUUID(), budgetId, "2026-04-01", "-5.00"),
        "chk_budget_versions_monthly_cap_positive");
  }

  private static UUID insertBudget(Connection connection) throws SQLException {
    UUID id = UUID.randomUUID();
    UUID categoryId = UUID.randomUUID();
    try (PreparedStatement statement =
        connection.prepareStatement(
            "INSERT INTO categories (id, name, type, created_at, last_modified_at)"
                + " VALUES (?, ?, 'EXPENSE', now(), now())")) {
      statement.setObject(1, categoryId);
      statement.setString(2, "Tombstone Test " + categoryId);
      statement.executeUpdate();
    }
    try (PreparedStatement statement =
        connection.prepareStatement(
            "INSERT INTO budgets (id, category_id, created_at, last_modified_at)"
                + " VALUES (?, ?, now(), now())")) {
      statement.setObject(1, id);
      statement.setObject(2, categoryId);
      statement.executeUpdate();
    }
    return id;
  }

  private static void insertVersion(
      Connection connection, UUID id, UUID budgetId, String effectiveFrom, String cap)
      throws SQLException {
    try (PreparedStatement statement =
        connection.prepareStatement(
            "INSERT INTO budget_versions (id, budget_id, monthly_cap, effective_from,"
                + " created_at, last_modified_at)"
                + " VALUES (?, ?, ?, CAST(? AS date), now(), now())")) {
      statement.setObject(1, id);
      statement.setObject(2, budgetId);
      statement.setBigDecimal(3, cap == null ? null : new BigDecimal(cap));
      statement.setString(4, effectiveFrom);
      statement.executeUpdate();
    }
  }
}
