package com.chm.myfinances.infrastructure.web.investmentreport;

import com.chm.myfinances.application.investmentreport.FiiPortfolioTotals;
import java.math.BigDecimal;

/** Totals over the returned portfolio rows (F046). */
public record FiiPortfolioTotalsResponse(
    BigDecimal currentValue, BigDecimal contributed, BigDecimal cotasHeld) {

  public static FiiPortfolioTotalsResponse from(FiiPortfolioTotals totals) {
    return new FiiPortfolioTotalsResponse(
        totals.currentValue(), totals.contributed(), totals.cotasHeld());
  }
}
