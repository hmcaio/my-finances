package com.chm.myfinances.testsupport.migration;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.chm.myfinances.testsupport.DatabaseIntegrationTest;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Savepoint;
import javax.sql.DataSource;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.datasource.DataSourceUtils;

/**
 * Base for a test of a constraint the latest schema holds: plain SQL against the shared
 * Testcontainers database Flyway already migrated, on the test's own transaction (rolled back
 * afterwards). Cheaper than {@link AbstractMigrationTest}, which migrates a throwaway schema from
 * V1 per test; use that one only for a seed or for rows that must predate a migration.
 */
@DatabaseIntegrationTest
public abstract class AbstractSchemaTest {

  @Autowired private DataSource dataSource;

  /** The test transaction's connection: never close it. */
  protected Connection connection;

  @BeforeEach
  void joinTheTestTransaction() {
    connection = DataSourceUtils.getConnection(dataSource);
  }

  /**
   * Asserts the database refused {@code action} with the named constraint. Postgres aborts the
   * whole transaction on an error, so the statement runs inside a savepoint that is rolled back.
   */
  protected void assertRejected(SqlAction action, String constraintName) throws SQLException {
    Savepoint savepoint = connection.setSavepoint();
    assertThatThrownBy(action::run)
        .isInstanceOf(SQLException.class)
        .hasMessageContaining(constraintName);
    connection.rollback(savepoint);
  }

  /** The single number {@code sql} selects (e.g. a {@code count(*)}), bound to {@code args}. */
  protected long count(String sql, Object... args) throws SQLException {
    try (PreparedStatement statement = connection.prepareStatement(sql)) {
      for (int i = 0; i < args.length; i++) {
        statement.setObject(i + 1, args[i]);
      }
      try (ResultSet rows = statement.executeQuery()) {
        rows.next();
        return rows.getLong(1);
      }
    }
  }
}
