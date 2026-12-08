package com.chm.myfinances.application.investmentreport;

import java.math.BigDecimal;
import java.util.UUID;

/**
 * One segment or ticker on both bases (F046, ADR 0038). {@code key} is {@code null} for the "No
 * segment" bucket; {@code segmentId} is set on ticker rows only. {@code differencePoints} is actual
 * minus planned in percentage points, at one decimal.
 */
public record FiiAllocationComparisonRow(
    UUID key,
    String label,
    UUID segmentId,
    BigDecimal actualPercent,
    BigDecimal plannedPercent,
    BigDecimal differencePoints) {}
