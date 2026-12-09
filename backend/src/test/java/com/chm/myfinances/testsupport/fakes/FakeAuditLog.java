package com.chm.myfinances.testsupport.fakes;

import com.chm.myfinances.application.auditlog.AuditEntry;
import com.chm.myfinances.application.auditlog.AuditLog;
import com.chm.myfinances.application.auditlog.AuditRecorder;
import com.chm.myfinances.application.auditlog.AuditReferenceLabels;
import java.util.ArrayList;
import java.util.List;

/**
 * Test double for {@link AuditLog}, shared across application-service tests (mirrors every other
 * {@code Fake*Repository} in this package). Just records every entry it's given, in order, so a
 * test can assert on exactly what a write use case emitted without a Spring context or a real
 * database.
 */
public final class FakeAuditLog implements AuditLog {

  private final List<AuditEntry> entries = new ArrayList<>();

  @Override
  public void record(AuditEntry entry) {
    entries.add(entry);
  }

  /** An {@link AuditRecorder} writing to this log, with no reference labels resolved. */
  public AuditRecorder recorder() {
    return new AuditRecorder(this, AuditReferenceLabels.none());
  }

  public List<AuditEntry> entries() {
    return entries;
  }

  public AuditEntry onlyEntry() {
    if (entries.size() != 1) {
      throw new AssertionError("expected exactly one audit entry, got " + entries.size());
    }
    return entries.get(0);
  }
}
