package com.chm.myfinances.infrastructure.web.ledger;

import com.chm.myfinances.application.ledger.LedgerDayTotal;
import java.math.BigDecimal;
import java.time.LocalDate;

/** API representation of {@link LedgerDayTotal} (F045). */
public record LedgerDayTotalResponse(
    LocalDate date, BigDecimal income, BigDecimal expense, BigDecimal net) {

  public static LedgerDayTotalResponse from(LedgerDayTotal total) {
    return new LedgerDayTotalResponse(total.date(), total.income(), total.expense(), total.net());
  }
}
