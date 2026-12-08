package com.chm.myfinances.infrastructure.web.investmentreport;

import com.chm.myfinances.application.investmentreport.TotalSeriesPoint;
import java.math.BigDecimal;
import java.time.YearMonth;

/** API representation of a {@link TotalSeriesPoint} (F046). */
public record TotalSeriesPointResponse(
    YearMonth month, BigDecimal value, BigDecimal contributed, BigDecimal contributedToDate) {

  public static TotalSeriesPointResponse from(TotalSeriesPoint point) {
    return new TotalSeriesPointResponse(
        point.month(), point.value(), point.contributed(), point.contributedToDate());
  }
}
