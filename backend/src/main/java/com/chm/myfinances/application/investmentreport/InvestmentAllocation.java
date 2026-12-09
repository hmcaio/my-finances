package com.chm.myfinances.application.investmentreport;

import java.util.List;

/** The allocation rows of one grouping and their total (ADR 0038). */
public record InvestmentAllocation(List<AllocationRow> rows, InvestmentAllocationTotals totals) {}
