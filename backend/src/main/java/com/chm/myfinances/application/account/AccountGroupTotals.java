package com.chm.myfinances.application.account;

import java.math.BigDecimal;

/** Current balances per account group (F045); {@code creditCardsOwed} is a positive amount owed. */
public record AccountGroupTotals(
    BigDecimal cashAndBank, BigDecimal creditCardsOwed, BigDecimal investments) {}
