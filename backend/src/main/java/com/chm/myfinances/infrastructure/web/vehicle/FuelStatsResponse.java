package com.chm.myfinances.infrastructure.web.vehicle;

import com.chm.myfinances.application.transaction.FuelStats;
import com.chm.myfinances.domain.transaction.FuelType;
import java.math.BigDecimal;
import java.time.LocalDate;

/** API representation of {@link FuelStats} (F046). */
public record FuelStatsResponse(
    BigDecimal avgKmPerLiterLast3Fills,
    BigDecimal spendPerKmLast90Days,
    LastFillResponse lastFill,
    BigDecimal spentThisYear,
    int fillUpsThisYear) {

  /** The latest fill-up, {@code null} for a vehicle with none. */
  public record LastFillResponse(LocalDate date, FuelType fuelType, BigDecimal pricePerLiter) {}

  public static FuelStatsResponse from(FuelStats stats) {
    FuelStats.LastFill lastFill = stats.lastFill();
    return new FuelStatsResponse(
        stats.avgKmPerLiterLast3Fills(),
        stats.spendPerKmLast90Days(),
        lastFill == null
            ? null
            : new LastFillResponse(lastFill.date(), lastFill.fuelType(), lastFill.pricePerLiter()),
        stats.spentThisYear(),
        stats.fillUpsThisYear());
  }
}
