package com.chm.myfinances.application.ledger;

import java.math.BigDecimal;
import java.time.LocalDate;

/** One day's income, expense and net over the filtered scope (F045); transfers never count. */
public record LedgerDayTotal(
    LocalDate date, BigDecimal income, BigDecimal expense, BigDecimal net) {}
