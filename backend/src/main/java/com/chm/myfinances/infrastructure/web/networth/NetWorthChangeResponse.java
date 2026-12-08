package com.chm.myfinances.infrastructure.web.networth;

import com.chm.myfinances.application.networth.NetWorthChange;
import java.math.BigDecimal;
import java.time.LocalDate;

/** {@code percent} is {@code null} when the net worth at {@code comparedTo} was zero (F045). */
public record NetWorthChangeResponse(LocalDate comparedTo, BigDecimal amount, BigDecimal percent) {

  public static NetWorthChangeResponse from(NetWorthChange change) {
    return new NetWorthChangeResponse(change.comparedTo(), change.amount(), change.percent());
  }
}
