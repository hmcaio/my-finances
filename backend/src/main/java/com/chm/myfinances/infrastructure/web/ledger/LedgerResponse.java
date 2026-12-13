package com.chm.myfinances.infrastructure.web.ledger;

import com.chm.myfinances.application.ledger.Ledger;
import com.chm.myfinances.application.ledger.LedgerRecurringSection;
import java.util.List;

/**
 * API representation of {@link Ledger} (F037): the entries newest first, the summary of the whole
 * filtered scope, whether more rows matched than the two lists hold, the totals of the dates shown
 * (F045) and, when asked for, the month's recurring block (F043), else {@code null}.
 */
public record LedgerResponse(
    List<LedgerEntryResponse> entries,
    LedgerSummaryResponse summary,
    boolean truncated,
    List<LedgerDayTotalResponse> dayTotals,
    LedgerRecurringResponse recurring) {

  public static LedgerResponse from(Ledger ledger) {
    return of(ledger, null);
  }

  /** {@code ledger} must have been read with the recurring rows split off. */
  public static LedgerResponse from(Ledger ledger, LedgerRecurringSection section) {
    return of(ledger, LedgerRecurringResponse.from(ledger, section));
  }

  private static LedgerResponse of(Ledger ledger, LedgerRecurringResponse recurring) {
    return new LedgerResponse(
        ledger.entries().stream()
            .map(entry -> LedgerEntryResponse.from(entry, ledger.recurringTemplateIdByVersionId()))
            .toList(),
        LedgerSummaryResponse.from(ledger.summary()),
        ledger.truncated(),
        ledger.dayTotals().stream().map(LedgerDayTotalResponse::from).toList(),
        recurring);
  }
}
