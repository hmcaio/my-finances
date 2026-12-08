package com.chm.myfinances.application.account;

import com.chm.myfinances.domain.account.Account;
import com.chm.myfinances.domain.account.AccountGroup;
import com.chm.myfinances.domain.account.AccountRepository;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** The Accounts page's group totals (F045, ADR 0038): today's balances per {@link AccountGroup}. */
@Service
public class AccountGroupTotalsQuery {

  private final AccountRepository accountRepository;
  private final AccountBalanceQuery balanceQuery;
  private final Clock clock;

  public AccountGroupTotalsQuery(
      AccountRepository accountRepository, AccountBalanceQuery balanceQuery, Clock clock) {
    this.accountRepository = accountRepository;
    this.balanceQuery = balanceQuery;
    this.clock = clock;
  }

  @Transactional(readOnly = true)
  public AccountGroupTotals totals(boolean includeClosed) {
    List<Account> accounts =
        accountRepository.findAll().stream()
            .filter(account -> includeClosed || !account.isClosed())
            .toList();
    Map<UUID, BigDecimal> balances = balanceQuery.balancesAsOf(accounts, LocalDate.now(clock));
    Map<AccountGroup, BigDecimal> sums = new EnumMap<>(AccountGroup.class);
    for (Account account : accounts) {
      sums.merge(
          AccountGroup.of(account.getType()), balances.get(account.getId()), BigDecimal::add);
    }
    return new AccountGroupTotals(
        sumOf(sums, AccountGroup.CASH_AND_BANK),
        sumOf(sums, AccountGroup.CREDIT_CARDS),
        sumOf(sums, AccountGroup.INVESTMENT_ACCOUNTS));
  }

  private static BigDecimal sumOf(Map<AccountGroup, BigDecimal> sums, AccountGroup group) {
    return sums.getOrDefault(group, BigDecimal.ZERO).setScale(2);
  }
}
