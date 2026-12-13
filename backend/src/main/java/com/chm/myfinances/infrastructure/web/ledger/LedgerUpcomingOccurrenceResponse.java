package com.chm.myfinances.infrastructure.web.ledger;

import com.chm.myfinances.application.ledger.LedgerRecurringSection.UpcomingRow;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

/** A cycle not yet due in the Ledger's Recurring section (F043): computed, never stored. */
public record LedgerUpcomingOccurrenceResponse(
    UUID templateId,
    LocalDate dueDate,
    BigDecimal amount,
    String description,
    UUID categoryId,
    UUID accountId) {

  static LedgerUpcomingOccurrenceResponse from(UpcomingRow row) {
    return new LedgerUpcomingOccurrenceResponse(
        row.templateId(),
        row.dueDate(),
        row.amount(),
        row.description(),
        row.categoryId(),
        row.accountId());
  }
}
