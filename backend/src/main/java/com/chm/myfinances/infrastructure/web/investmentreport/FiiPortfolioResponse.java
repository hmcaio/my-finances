package com.chm.myfinances.infrastructure.web.investmentreport;

import com.chm.myfinances.application.investmentreport.FiiPortfolio;
import java.util.List;

/** {@code GET /api/fii/portfolio}: the rows and their totals (F046). */
public record FiiPortfolioResponse(
    List<FiiPortfolioRowResponse> rows, FiiPortfolioTotalsResponse totals) {

  public static FiiPortfolioResponse from(FiiPortfolio portfolio) {
    return new FiiPortfolioResponse(
        portfolio.rows().stream().map(FiiPortfolioRowResponse::from).toList(),
        FiiPortfolioTotalsResponse.from(portfolio.totals()));
  }
}
