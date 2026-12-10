package com.chm.myfinances.application.backupstatus;

import java.time.Instant;

/**
 * The F018 backup sidecar's status marker (spec's Backend section), read from {@code status.json}
 * through {@link BackupStatusPort}. Fields mirror the marker's own documented shape (ADR 0015)
 * exactly - ids, timestamps and counts only, never an amount, description or entity name (ADR
 * 0011). {@code targetType} and {@code lastError} stay plain {@code String} (not an enum) because
 * they are opaque categories written by a separate shell-script codebase (the sidecar), not a value
 * this backend ever constructs or validates - {@link BackupStateDeriver} compares them
 * case-insensitively/by presence rather than parsing them strictly. {@code offsiteDeclared} is the
 * operator's word that a bind-mounted folder is copied off this machine ({@code
 * BACKUP_DIR_IS_OFFSITE=1}); a marker without the field reads as {@code false}.
 */
public record BackupStatus(
    Instant lastSuccessAt,
    Instant lastAttemptAt,
    String lastError,
    String imageTag,
    String buildId,
    String schemaVersion,
    String targetType,
    boolean offsiteDeclared,
    boolean remoteConfigured,
    Boolean remoteOk,
    int count) {

  /**
   * The {@code lastError} category for a backups folder that is an in-memory mount (issue #239):
   * the sidecar writes it, and the backend reports it too when its own view of the folder is one.
   */
  public static final String STORAGE_NOT_PERSISTENT = "storage_not_persistent";

  /**
   * The {@code lastError} category the backend reports when a marker is expected (prod) and none
   * can be read (issue #387). The sidecar never writes it.
   */
  public static final String STATUS_MISSING = "status_missing";
}
