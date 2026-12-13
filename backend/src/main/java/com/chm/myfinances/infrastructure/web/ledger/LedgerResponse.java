package com.chm.myfinances.infrastructure.web.ledger;

import com.chm.myfinances.application.ledger.Ledger;
import java.util.List;

/**
 * API representation of {@link Ledger} (F037): the entries newest first, the summary of the whole
 * filtered scope, whether more rows matched than {@code entries} holds, and the totals of the dates
 * shown (F045).
 */
public record LedgerResponse(
    List<LedgerEntryResponse> entries,
    LedgerSummaryResponse summary,
    boolean truncated,
    List<LedgerDayTotalResponse> dayTotals) {

  public static LedgerResponse from(Ledger ledger) {
    return new LedgerResponse(
        ledger.entries().stream()
            .map(entry -> LedgerEntryResponse.from(entry, ledger.recurringTemplateIdByVersionId()))
            .toList(),
        LedgerSummaryResponse.from(ledger.summary()),
        ledger.truncated(),
        ledger.dayTotals().stream().map(LedgerDayTotalResponse::from).toList());
  }
}
