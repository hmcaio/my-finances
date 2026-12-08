package com.chm.myfinances.testsupport.migration;

import java.sql.SQLException;

/** A JDBC statement a schema test expects the database to refuse. */
@FunctionalInterface
public interface SqlAction {
  void run() throws SQLException;
}
