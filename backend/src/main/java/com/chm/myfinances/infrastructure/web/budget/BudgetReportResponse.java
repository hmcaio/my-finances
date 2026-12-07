package com.chm.myfinances.infrastructure.web.budget;

import com.chm.myfinances.application.budget.BudgetReport;
import java.math.BigDecimal;
import java.util.List;

/** {@code GET /api/budgets/report}: the lines and the totals of those with a cap (F045). */
public record BudgetReportResponse(List<BudgetReportLineResponse> lines, Totals totals) {

  public record Totals(BigDecimal cap, BigDecimal actual, BigDecimal remaining) {}

  public static BudgetReportResponse from(BudgetReport report) {
    return new BudgetReportResponse(
        report.lines().stream().map(BudgetReportLineResponse::from).toList(),
        new Totals(report.totals().cap(), report.totals().actual(), report.totals().remaining()));
  }
}
