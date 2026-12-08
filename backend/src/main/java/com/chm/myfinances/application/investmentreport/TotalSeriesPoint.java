package com.chm.myfinances.application.investmentreport;

import java.math.BigDecimal;
import java.time.YearMonth;

/**
 * One month of the value series summed over every product (F046, ADR 0038). {@code value} is {@code
 * null} when no product had a value yet; {@code contributed} is that month's net contributions, as
 * in {@link SeriesPoint}; {@code contributedToDate} is the running total through the month,
 * including everything before the requested range.
 */
public record TotalSeriesPoint(
    YearMonth month, BigDecimal value, BigDecimal contributed, BigDecimal contributedToDate) {}
