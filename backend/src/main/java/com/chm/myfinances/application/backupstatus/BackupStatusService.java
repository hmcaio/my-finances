package com.chm.myfinances.application.backupstatus;

import java.time.Clock;
import java.time.Instant;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

/**
 * The one read use case for the backup status banner/endpoint (F018 spec's Backend section): reads
 * the marker through {@link BackupStatusPort}, then derives {@link BackupState} and {@code
 * localOnly} with the pure {@link BackupStateDeriver} - same "one @Service per aggregate" shape as
 * {@code AuditLogService} for a read-only concern with no write use cases of its own (writes come
 * entirely from the sidecar, a separate shell-script codebase, through the mounted file).
 */
@Service
public class BackupStatusService {

  private final BackupStatusPort backupStatusPort;
  private final Clock clock;
  private final boolean markerExpected;

  public BackupStatusService(
      BackupStatusPort backupStatusPort,
      Clock clock,
      @Value("${myfinances.backup.marker-expected}") boolean markerExpected) {
    this.backupStatusPort = backupStatusPort;
    this.clock = clock;
    this.markerExpected = markerExpected;
  }

  public BackupStatusReport getStatus() {
    Optional<BackupStatus> status = backupStatusPort.read();
    if (status.isEmpty()) {
      // Prod needs no grace period: compose starts the backend only after the sidecar's first
      // check, which writes the marker whether or not the backup succeeded.
      return markerExpected ? BackupStatusReport.missing() : BackupStatusReport.unknown();
    }
    Instant now = clock.instant();
    BackupState state = BackupStateDeriver.deriveState(status.get(), now);
    boolean localOnly = BackupStateDeriver.isLocalOnly(status.get());
    return BackupStatusReport.of(status.get(), state, localOnly);
  }
}
