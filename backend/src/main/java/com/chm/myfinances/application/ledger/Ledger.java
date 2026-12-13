package com.chm.myfinances.application.ledger;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * The Ledger read model (F037): the newest-first entries (at most {@link LedgerQuery#MAX_ENTRIES}),
 * the summary of the whole filtered scope, whether more rows matched than the entries show, and the
 * {@code dayTotals} of the dates shown, newest first (F045).
 *
 * <p>{@code recurringTemplateIdByVersionId} names the template behind each returned transaction
 * that was confirmed from one (F043). {@code recurringConfirmed} is empty unless the read split
 * those transactions out of {@code entries}; it holds them oldest first, then by description.
 */
public record Ledger(
    List<LedgerEntry> entries,
    LedgerSummary summary,
    boolean truncated,
    List<LedgerDayTotal> dayTotals,
    List<LedgerEntry> recurringConfirmed,
    Map<UUID, UUID> recurringTemplateIdByVersionId,
    BigDecimal recurringConfirmedNet) {}
