package com.chm.myfinances.infrastructure.web.investmentreport;

import com.chm.myfinances.application.investmentreport.InvestmentAllocation;
import java.util.List;

/** {@code GET /api/investments/allocation}: the rows and their total (ADR 0038). */
public record InvestmentAllocationResponse(
    List<AllocationRowResponse> rows, InvestmentAllocationTotalsResponse totals) {

  public static InvestmentAllocationResponse from(InvestmentAllocation allocation) {
    return new InvestmentAllocationResponse(
        allocation.rows().stream().map(AllocationRowResponse::from).toList(),
        InvestmentAllocationTotalsResponse.from(allocation.totals()));
  }
}
