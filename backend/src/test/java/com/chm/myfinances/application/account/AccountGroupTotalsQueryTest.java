package com.chm.myfinances.application.account;

import static org.assertj.core.api.Assertions.assertThat;

import com.chm.myfinances.application.investmentsnapshot.LatestInvestmentSnapshotQuery;
import com.chm.myfinances.domain.account.Account;
import com.chm.myfinances.domain.category.CategoryType;
import com.chm.myfinances.domain.investmentholding.InvestmentHolding;
import com.chm.myfinances.domain.investmentsnapshot.InvestmentSnapshot;
import com.chm.myfinances.testsupport.TestClocks;
import com.chm.myfinances.testsupport.fakes.FakeAccountLedgerActivity;
import com.chm.myfinances.testsupport.fakes.FakeAccountRepository;
import com.chm.myfinances.testsupport.fakes.FakeInvestmentHoldingRepository;
import com.chm.myfinances.testsupport.fakes.FakeInvestmentSnapshotRepository;
import com.chm.myfinances.testsupport.fakes.FakeTransactionRepository;
import com.chm.myfinances.testsupport.fakes.FakeTransferRepository;
import com.chm.myfinances.testsupport.mothers.AccountMother;
import com.chm.myfinances.testsupport.mothers.InvestmentHoldingMother;
import com.chm.myfinances.testsupport.mothers.TransactionMother;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** F045: current balances summed per account group. */
class AccountGroupTotalsQueryTest {

  private static final LocalDate TODAY = LocalDate.of(2026, 6, 15);
  private static final LocalDate OPENED = LocalDate.of(2026, 1, 1);

  private final FakeAccountRepository accountRepository = new FakeAccountRepository();
  private final FakeTransactionRepository transactionRepository = new FakeTransactionRepository();
  private final FakeInvestmentHoldingRepository holdingRepository =
      new FakeInvestmentHoldingRepository();
  private final FakeInvestmentSnapshotRepository snapshotRepository =
      new FakeInvestmentSnapshotRepository();
  private final AccountGroupTotalsQuery query =
      new AccountGroupTotalsQuery(
          accountRepository,
          new AccountBalanceQuery(
              new FakeAccountLedgerActivity(transactionRepository, new FakeTransferRepository()),
              holdingRepository,
              new LatestInvestmentSnapshotQuery(snapshotRepository, holdingRepository)),
          TestClocks.fixedAtStartOf(TODAY));

  private Account save(AccountMother mother, String openingBalance) {
    return accountRepository.save(
        mother
            .withOpeningBalance(new BigDecimal(openingBalance))
            .withOpeningBalanceDate(OPENED)
            .build());
  }

  private void snapshot(InvestmentHolding holding, LocalDate date, String balance) {
    snapshotRepository.save(
        InvestmentSnapshot.create(
            UUID.randomUUID(), holding.getId(), date, new BigDecimal(balance)));
  }

  @Test
  void sumsTheCurrentBalancesPerGroupWithTheAmountOwedPositive() {
    Account checking = save(AccountMother.checking(), "1000.00");
    save(AccountMother.savings(), "500.00");
    save(AccountMother.cashWallet(), "50.00");
    save(AccountMother.creditCard(), "200.00");
    transactionRepository.save(
        TransactionMother.expense()
            .withAccountId(checking.getId())
            .withType(CategoryType.EXPENSE)
            .withAmount(new BigDecimal("25.00"))
            .withDate(TODAY)
            .build());

    AccountGroupTotals totals = query.totals(false);

    assertThat(totals.cashAndBank()).isEqualTo(new BigDecimal("1525.00"));
    assertThat(totals.creditCardsOwed()).isEqualTo(new BigDecimal("200.00"));
    assertThat(totals.investments()).isEqualTo(new BigDecimal("0.00"));
  }

  @Test
  void investmentAccountsCountAtTheirHoldingsLatestSnapshots() {
    Account broker = accountRepository.save(AccountMother.investment().build());
    InvestmentHolding first =
        holdingRepository.save(
            InvestmentHoldingMother.holding().withAccountId(broker.getId()).build());
    InvestmentHolding second =
        holdingRepository.save(
            InvestmentHoldingMother.holding().withAccountId(broker.getId()).build());
    snapshot(first, TODAY.minusMonths(2), "1000.00");
    snapshot(first, TODAY.minusDays(1), "1100.00");
    snapshot(second, TODAY.minusMonths(1), "400.00");

    assertThat(query.totals(false).investments()).isEqualTo(new BigDecimal("1500.00"));
  }

  @Test
  void closedAccountsCountOnlyWhenAskedFor() {
    save(AccountMother.checking(), "100.00");
    Account closed = save(AccountMother.savings(), "70.00");
    closed.close(TODAY.minusDays(10));
    accountRepository.save(closed);

    assertThat(query.totals(false).cashAndBank()).isEqualTo(new BigDecimal("100.00"));
    assertThat(query.totals(true).cashAndBank()).isEqualTo(new BigDecimal("170.00"));
  }

  @Test
  void noAccountsIsZeroInEveryGroup() {
    BigDecimal zero = new BigDecimal("0.00");

    assertThat(query.totals(false)).isEqualTo(new AccountGroupTotals(zero, zero, zero));
  }
}
