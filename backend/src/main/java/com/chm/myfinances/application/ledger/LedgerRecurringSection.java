package com.chm.myfinances.application.ledger;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * What one month still expects from the recurring templates (F043): the occurrences waiting to be
 * confirmed and those not yet due, each list by date, then description. {@code toGo} is their net,
 * income minus expense (ADR 0038). Neither is money that moved, so no summary counts them.
 */
public record LedgerRecurringSection(
    List<PendingRow> pending, List<UpcomingRow> upcoming, BigDecimal toGo) {

  /** A pending occurrence, with its template's account, category and description. */
  public record PendingRow(
      UUID occurrenceId,
      UUID templateId,
      LocalDate dueDate,
      BigDecimal amount,
      String description,
      UUID categoryId,
      UUID accountId) {}

  /** A cycle not yet due: computed, never stored. */
  public record UpcomingRow(
      UUID templateId,
      LocalDate dueDate,
      BigDecimal amount,
      String description,
      UUID categoryId,
      UUID accountId) {}

  /** No pending or upcoming row. */
  public static LedgerRecurringSection empty() {
    return new LedgerRecurringSection(List.of(), List.of(), BigDecimal.ZERO.setScale(2));
  }
}
