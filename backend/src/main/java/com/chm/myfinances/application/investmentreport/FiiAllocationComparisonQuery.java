package com.chm.myfinances.application.investmentreport;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.YearMonth;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Stream;
import org.springframework.stereotype.Service;

/**
 * Actual against planned FII allocation, one row per segment or ticker present on either side
 * (F046, ADR 0038). Both sides come from {@link FiiAllocationQuery}, so the shares match its own; a
 * side the key is missing from counts as 0. Largest actual share first, label as the tie-break.
 */
@Service
public class FiiAllocationComparisonQuery {

  private static final Comparator<FiiAllocationComparisonRow> BY_ACTUAL_THEN_LABEL =
      Comparator.comparing(FiiAllocationComparisonRow::actualPercent, Comparator.reverseOrder())
          .thenComparing(FiiAllocationComparisonRow::label);

  private final FiiAllocationQuery allocationQuery;

  public FiiAllocationComparisonQuery(FiiAllocationQuery allocationQuery) {
    this.allocationQuery = allocationQuery;
  }

  public List<FiiAllocationComparisonRow> compare(FiiAllocationGroupBy groupBy, YearMonth month) {
    // The "No segment" bucket has a null key, which both maps accept.
    Map<UUID, FiiAllocationRow> actual = byKey(FiiAllocationBasis.ACTUAL, groupBy, month);
    Map<UUID, FiiAllocationRow> planned = byKey(FiiAllocationBasis.PLANNED, groupBy, month);
    return Stream.concat(actual.keySet().stream(), planned.keySet().stream())
        .distinct()
        .map(key -> row(actual.get(key), planned.get(key)))
        .sorted(BY_ACTUAL_THEN_LABEL)
        .toList();
  }

  private Map<UUID, FiiAllocationRow> byKey(
      FiiAllocationBasis basis, FiiAllocationGroupBy groupBy, YearMonth month) {
    Map<UUID, FiiAllocationRow> rows = new LinkedHashMap<>();
    for (FiiAllocationRow row : allocationQuery.allocation(basis, groupBy, month)) {
      rows.put(row.key(), row);
    }
    return rows;
  }

  private static FiiAllocationComparisonRow row(FiiAllocationRow actual, FiiAllocationRow planned) {
    FiiAllocationRow either = actual != null ? actual : planned;
    BigDecimal actualPercent = actual != null ? actual.percentage() : BigDecimal.ZERO;
    BigDecimal plannedPercent = planned != null ? planned.percentage() : BigDecimal.ZERO;
    return new FiiAllocationComparisonRow(
        either.key(),
        either.label(),
        either.segmentId(),
        actualPercent,
        plannedPercent,
        actualPercent.subtract(plannedPercent).setScale(1, RoundingMode.HALF_UP));
  }
}
