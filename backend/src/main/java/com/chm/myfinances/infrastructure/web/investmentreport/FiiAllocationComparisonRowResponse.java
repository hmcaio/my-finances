package com.chm.myfinances.infrastructure.web.investmentreport;

import com.chm.myfinances.application.investmentreport.FiiAllocationComparisonRow;
import java.math.BigDecimal;
import java.util.UUID;

/** API representation of a {@link FiiAllocationComparisonRow} (F046). */
public record FiiAllocationComparisonRowResponse(
    UUID key,
    String label,
    UUID segmentId,
    BigDecimal actualPercent,
    BigDecimal plannedPercent,
    BigDecimal differencePoints) {

  public static FiiAllocationComparisonRowResponse from(FiiAllocationComparisonRow row) {
    return new FiiAllocationComparisonRowResponse(
        row.key(),
        row.label(),
        row.segmentId(),
        row.actualPercent(),
        row.plannedPercent(),
        row.differencePoints());
  }
}
