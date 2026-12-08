package com.chm.myfinances.infrastructure.web.transaction;

import com.chm.myfinances.application.transaction.MonthlySpend;
import java.math.BigDecimal;
import java.util.List;

/** {@code GET /api/transactions/spend-by-category}: the lines and the month's total (F045). */
public record MonthlySpendResponse(List<CategorySpendResponse> lines, BigDecimal total) {

  public static MonthlySpendResponse from(MonthlySpend spend) {
    return new MonthlySpendResponse(
        spend.lines().stream().map(CategorySpendResponse::from).toList(), spend.total());
  }
}
