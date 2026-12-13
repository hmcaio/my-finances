package com.chm.myfinances.infrastructure.web.ledger;

import java.math.BigDecimal;

/**
 * The Recurring section's header amounts (F043, ADR 0038), both income minus expense: {@code
 * confirmed} over every matching confirmed row, {@code toGo} over the pending and upcoming ones.
 */
public record LedgerRecurringTotalsResponse(BigDecimal confirmed, BigDecimal toGo) {}
