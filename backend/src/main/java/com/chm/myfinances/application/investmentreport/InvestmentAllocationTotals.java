package com.chm.myfinances.application.investmentreport;

import java.math.BigDecimal;

/** Totals over the rows of one {@link InvestmentAllocation}; zero when it has none. */
public record InvestmentAllocationTotals(BigDecimal totalValue) {}
