package com.chm.myfinances.infrastructure.persistence.category;

import com.chm.myfinances.testsupport.migration.AbstractSchemaTest;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/**
 * Proves the {@code uq_categories_single_built_in_per_type} partial unique index {@code
 * V14__builtin_categories.sql} adds. The tests of V14's one-off adoption of existing seed rows were
 * retired (issue #89, B6); {@code V2CategorySeedMigrationTest} still covers the protected set a
 * fresh database ends up with.
 *
 * <p>Runs against the latest schema (see {@link AbstractSchemaTest}), which already holds the
 * seeded built-in {@code EXPENSE} row.
 */
class BuiltInCategoriesSchemaTest extends AbstractSchemaTest {

  @Test
  void theSchemaRefusesASecondBuiltInCategoryOfTheSameType() throws Exception {
    // The seeded "Other Expense" is the built-in EXPENSE row; flag a second one.
    insertCategory(connection, "Another Expense Category Test", "EXPENSE");

    try (Statement statement = connection.createStatement()) {
      assertRejected(
          () ->
              statement.executeUpdate(
                  "UPDATE categories SET built_in = true"
                      + " WHERE name = 'Another Expense Category Test'"),
          "uq_categories_single_built_in_per_type");
    }
  }

  private static void insertCategory(Connection connection, String name, String type)
      throws SQLException {
    try (PreparedStatement statement =
        connection.prepareStatement(
            "INSERT INTO categories (id, name, type, created_at, last_modified_at)"
                + " VALUES (?, ?, ?, now(), now())")) {
      statement.setObject(1, UUID.randomUUID());
      statement.setString(2, name);
      statement.setString(3, type);
      statement.executeUpdate();
    }
  }
}
