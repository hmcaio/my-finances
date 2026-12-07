package com.chm.myfinances.infrastructure.web.networth;

import com.chm.myfinances.application.networth.NetWorthChange;
import com.chm.myfinances.application.networth.NetWorthPoint;
import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * {@code GET /api/net-worth}: a point's fields plus its change since last month (F045), {@code
 * null} when there is nothing to compare with. The trend keeps {@link NetWorthPointResponse}.
 */
public record NetWorthResponse(
    LocalDate date,
    BigDecimal netWorth,
    BigDecimal assets,
    BigDecimal liabilities,
    BigDecimal investments,
    Change change) {

  /** {@code percent} is {@code null} when the net worth at {@code comparedTo} was zero. */
  public record Change(LocalDate comparedTo, BigDecimal amount, BigDecimal percent) {}

  public static NetWorthResponse from(NetWorthPoint point, NetWorthChange change) {
    return new NetWorthResponse(
        point.date(),
        point.netWorth(),
        point.assets(),
        point.liabilities(),
        point.investments(),
        change == null ? null : new Change(change.comparedTo(), change.amount(), change.percent()));
  }
}
