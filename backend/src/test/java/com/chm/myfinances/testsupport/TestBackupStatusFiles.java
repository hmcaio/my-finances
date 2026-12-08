package com.chm.myfinances.testsupport;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;

/**
 * Where every test context reads the backup status marker from ({@code TestcontainersConfiguration}
 * points {@code myfinances.backup.*} here): one temp folder per test JVM, so a test can write the
 * marker without a context of its own, and no test reads the host's {@code /backups}.
 */
public final class TestBackupStatusFiles {

  private static final Path DIRECTORY = createDirectory();

  private TestBackupStatusFiles() {}

  /** The marker file the backup sidecar would write; absent unless a test writes it. */
  public static Path marker() {
    return DIRECTORY.resolve("status.json");
  }

  /**
   * A mountinfo path that never exists, so the adapter never reports the temp folder as in-memory
   * storage (a host whose /tmp is a tmpfs would otherwise turn every marker into
   * storage_not_persistent, issue #239).
   */
  public static Path noMountInfo() {
    return DIRECTORY.resolve("no-mountinfo");
  }

  private static Path createDirectory() {
    try {
      Path directory = Files.createTempDirectory("backup-status-test");
      directory.toFile().deleteOnExit();
      return directory;
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    }
  }
}
