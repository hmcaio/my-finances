package com.chm.myfinances.application.budget;

import java.math.BigDecimal;

/** Totals over the lines that have a cap (F045); {@code remaining} is negative when over. */
public record BudgetReportTotals(BigDecimal cap, BigDecimal actual, BigDecimal remaining) {}
