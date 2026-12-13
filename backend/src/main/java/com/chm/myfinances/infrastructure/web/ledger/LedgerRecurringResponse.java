package com.chm.myfinances.infrastructure.web.ledger;

import com.chm.myfinances.application.ledger.Ledger;
import com.chm.myfinances.application.ledger.LedgerRecurringSection;
import java.util.List;

/**
 * The month's Recurring section (F043): what was confirmed from a template, what waits to be and
 * what is not due yet, each by date then description.
 */
public record LedgerRecurringResponse(
    List<LedgerEntryResponse> confirmed,
    List<LedgerPendingOccurrenceResponse> pending,
    List<LedgerUpcomingOccurrenceResponse> upcoming,
    LedgerRecurringTotalsResponse totals) {

  static LedgerRecurringResponse from(Ledger ledger, LedgerRecurringSection section) {
    return new LedgerRecurringResponse(
        ledger.recurringConfirmed().stream()
            .map(entry -> LedgerEntryResponse.from(entry, ledger.recurringTemplateIdByVersionId()))
            .toList(),
        section.pending().stream().map(LedgerPendingOccurrenceResponse::from).toList(),
        section.upcoming().stream().map(LedgerUpcomingOccurrenceResponse::from).toList(),
        new LedgerRecurringTotalsResponse(ledger.recurringConfirmedNet(), section.toGo()));
  }
}
