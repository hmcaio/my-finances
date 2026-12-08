package com.chm.myfinances.application.budget;

import java.util.List;

/** A month's budget-vs-actual lines and their totals (F045, ADR 0038). */
public record BudgetReport(List<BudgetReportLine> lines, BudgetReportTotals totals) {}
