package com.chm.myfinances.application.transaction;

import com.chm.myfinances.domain.transaction.FuelType;
import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * A vehicle's fuel statistics (F046, ADR 0038). A figure with no data behind it is {@code null},
 * never 0; the year totals are real sums, so they are 0 in a year with no fill-up.
 */
public record FuelStats(
    BigDecimal avgKmPerLiterLast3Fills,
    BigDecimal spendPerKmLast90Days,
    LastFill lastFill,
    BigDecimal spentThisYear,
    int fillUpsThisYear) {

  /** The latest fill-up; {@code pricePerLiter} is as recorded (3 decimals). */
  public record LastFill(LocalDate date, FuelType fuelType, BigDecimal pricePerLiter) {}
}
