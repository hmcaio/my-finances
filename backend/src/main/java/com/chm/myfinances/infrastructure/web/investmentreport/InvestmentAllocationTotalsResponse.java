package com.chm.myfinances.infrastructure.web.investmentreport;

import com.chm.myfinances.application.investmentreport.InvestmentAllocationTotals;
import java.math.BigDecimal;

/** Totals over the returned allocation rows. */
public record InvestmentAllocationTotalsResponse(BigDecimal totalValue) {

  public static InvestmentAllocationTotalsResponse from(InvestmentAllocationTotals totals) {
    return new InvestmentAllocationTotalsResponse(totals.totalValue());
  }
}
