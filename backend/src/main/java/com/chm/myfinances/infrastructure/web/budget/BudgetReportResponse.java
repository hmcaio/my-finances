package com.chm.myfinances.infrastructure.web.budget;

import com.chm.myfinances.application.budget.BudgetReport;
import java.util.List;

/** {@code GET /api/budgets/report}: the lines and the totals of those with a cap (F045). */
public record BudgetReportResponse(
    List<BudgetReportLineResponse> lines, BudgetReportTotalsResponse totals) {

  public static BudgetReportResponse from(BudgetReport report) {
    return new BudgetReportResponse(
        report.lines().stream().map(BudgetReportLineResponse::from).toList(),
        BudgetReportTotalsResponse.from(report.totals()));
  }
}
