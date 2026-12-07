package com.chm.myfinances.domain.account;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.EnumSource;

/** F045: every account type belongs to exactly one account group (GLOSSARY.md). */
class AccountGroupTest {

  @ParameterizedTest
  @CsvSource({
    "CHECKING, CASH_AND_BANK",
    "SAVINGS, CASH_AND_BANK",
    "CASH_WALLET, CASH_AND_BANK",
    "CREDIT_CARD, CREDIT_CARDS",
    "INVESTMENT, INVESTMENT_ACCOUNTS"
  })
  void groupsEachType(AccountType type, AccountGroup group) {
    assertThat(AccountGroup.of(type)).isEqualTo(group);
  }

  @ParameterizedTest
  @EnumSource(AccountType.class)
  void leavesNoTypeUngrouped(AccountType type) {
    assertThat(AccountGroup.of(type)).isNotNull();
  }
}
