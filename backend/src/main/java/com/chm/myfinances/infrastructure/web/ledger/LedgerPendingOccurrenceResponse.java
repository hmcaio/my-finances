package com.chm.myfinances.infrastructure.web.ledger;

import com.chm.myfinances.application.ledger.LedgerRecurringSection.PendingRow;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

/** A pending occurrence in the Ledger's Recurring section (F043). */
public record LedgerPendingOccurrenceResponse(
    UUID occurrenceId,
    UUID templateId,
    LocalDate dueDate,
    BigDecimal amount,
    String description,
    UUID categoryId,
    UUID accountId) {

  static LedgerPendingOccurrenceResponse from(PendingRow row) {
    return new LedgerPendingOccurrenceResponse(
        row.occurrenceId(),
        row.templateId(),
        row.dueDate(),
        row.amount(),
        row.description(),
        row.categoryId(),
        row.accountId());
  }
}
