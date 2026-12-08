package com.chm.myfinances.infrastructure.web.budget;

import com.chm.myfinances.application.budget.BudgetReportTotals;
import java.math.BigDecimal;

/** Totals over the lines that have a cap (F045). */
public record BudgetReportTotalsResponse(BigDecimal cap, BigDecimal actual, BigDecimal remaining) {

  public static BudgetReportTotalsResponse from(BudgetReportTotals totals) {
    return new BudgetReportTotalsResponse(totals.cap(), totals.actual(), totals.remaining());
  }
}
