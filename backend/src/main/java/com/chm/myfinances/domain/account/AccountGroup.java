package com.chm.myfinances.domain.account;

/**
 * Account group (GLOSSARY.md): the three fixed sets of account types the Accounts page totals by.
 * Derived from the type, never stored.
 */
public enum AccountGroup {
  CASH_AND_BANK,
  CREDIT_CARDS,
  INVESTMENT_ACCOUNTS;

  public static AccountGroup of(AccountType type) {
    return switch (type) {
      case CHECKING, SAVINGS, CASH_WALLET -> CASH_AND_BANK;
      case CREDIT_CARD -> CREDIT_CARDS;
      case INVESTMENT -> INVESTMENT_ACCOUNTS;
    };
  }
}
