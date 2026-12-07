package com.chm.myfinances.infrastructure.web.account;

import com.chm.myfinances.application.account.AccountGroupTotals;
import java.math.BigDecimal;

/** {@code GET /api/accounts/totals} (F045); {@code creditCardsOwed} is a positive amount owed. */
public record AccountGroupTotalsResponse(
    BigDecimal cashAndBank, BigDecimal creditCardsOwed, BigDecimal investments) {

  public static AccountGroupTotalsResponse from(AccountGroupTotals totals) {
    return new AccountGroupTotalsResponse(
        totals.cashAndBank(), totals.creditCardsOwed(), totals.investments());
  }
}
