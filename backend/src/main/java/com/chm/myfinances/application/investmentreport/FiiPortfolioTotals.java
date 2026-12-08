package com.chm.myfinances.application.investmentreport;

import java.math.BigDecimal;

/** Totals over the rows of one {@link FiiPortfolio}; zero when it has none. */
public record FiiPortfolioTotals(
    BigDecimal currentValue, BigDecimal contributed, BigDecimal cotasHeld) {}
