package com.chm.myfinances.application.investmentreport;

import java.util.List;

/** The FII portfolio rows and their totals (F046, ADR 0038). */
public record FiiPortfolio(List<FiiPortfolioRow> rows, FiiPortfolioTotals totals) {}
