package com.chm.myfinances.application.account;

import static org.assertj.core.api.Assertions.assertThat;

import com.chm.myfinances.application.investmentsnapshot.LatestInvestmentSnapshotQuery;
import com.chm.myfinances.domain.account.Account;
import com.chm.myfinances.domain.category.CategoryType;
import com.chm.myfinances.domain.investmentholding.InvestmentHolding;
import com.chm.myfinances.domain.transaction.Transaction;
import com.chm.myfinances.domain.transfer.Transfer;
import com.chm.myfinances.testsupport.fakes.FakeAccountLedgerActivity;
import com.chm.myfinances.testsupport.fakes.FakeInvestmentHoldingRepository;
import com.chm.myfinances.testsupport.fakes.FakeInvestmentSnapshotRepository;
import com.chm.myfinances.testsupport.fakes.FakeTransactionRepository;
import com.chm.myfinances.testsupport.fakes.FakeTransferRepository;
import com.chm.myfinances.testsupport.mothers.AccountMother;
import com.chm.myfinances.testsupport.mothers.InvestmentHoldingMother;
import com.chm.myfinances.testsupport.mothers.InvestmentSnapshotMother;
import com.chm.myfinances.testsupport.mothers.TransactionMother;
import com.chm.myfinances.testsupport.mothers.TransferMother;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/**
 * Tests for {@link AccountBalanceQuery} (F003 spec, extended by F004 and F005): opening balance
 * plus real transaction and transfer activity. A transaction's contribution is signed by its type
 * and the account's own type (PRD S5.3/S5.4) - an expense reduces an asset account's balance and
 * increases a credit card account's owed balance; income does the reverse. A transfer's
 * contribution (PRD S5.5) is simpler: the source account's balance always decreases by the transfer
 * amount; the destination account's balance increases if it's an asset account, or its owed amount
 * decreases if it's a credit card account.
 */
class AccountBalanceQueryTest {

  private final FakeTransactionRepository transactionRepository = new FakeTransactionRepository();
  private final FakeTransferRepository transferRepository = new FakeTransferRepository();
  private final FakeInvestmentHoldingRepository holdingRepository =
      new FakeInvestmentHoldingRepository();
  private final FakeInvestmentSnapshotRepository snapshotRepository =
      new FakeInvestmentSnapshotRepository();
  private final AccountBalanceQuery query =
      new AccountBalanceQuery(
          new FakeAccountLedgerActivity(transactionRepository, transferRepository),
          holdingRepository,
          new LatestInvestmentSnapshotQuery(snapshotRepository, holdingRepository));

  /** A holding of a brand-new product in {@code investment} (F022: value lives on the holding). */
  private InvestmentHolding holdingIn(Account investment, String name) {
    return holdingRepository.save(
        InvestmentHoldingMother.holding().withAccountId(investment.getId()).build());
  }

  private void snapshot(InvestmentHolding holding, LocalDate date, String balance) {
    snapshotRepository.save(InvestmentSnapshotMother.snapshot(holding.getId(), date, balance));
  }

  private static Transaction transactionOn(
      LocalDate date, BigDecimal amount, CategoryType type, UUID accountId) {
    return TransactionMother.expense()
        .withDate(date)
        .withAmount(amount)
        .withType(type)
        .withAccountId(accountId)
        .withDescription("Test transaction")
        .build();
  }

  private static Transfer transferOn(
      LocalDate date, BigDecimal amount, UUID fromAccountId, UUID toAccountId) {
    return TransferMother.transfer()
        .withDate(date)
        .withFromAccountId(fromAccountId)
        .withToAccountId(toAccountId)
        .withAmount(amount)
        .withDescription("Test transfer")
        .build();
  }

  @Test
  void balanceAsOfReturnsOpeningBalanceWhenNoActivityExists() {
    Account account =
        AccountMother.checking()
            .withOpeningBalance(new BigDecimal("321.45"))
            .withOpeningBalanceDate(LocalDate.of(2026, 1, 1))
            .build();

    BigDecimal balance = query.balanceAsOf(account, LocalDate.now());

    assertThat(balance).isEqualByComparingTo("321.45");
  }

  @Test
  void balanceAsOfOnAssetAccountAddsIncomeAndSubtractsExpense() {
    Account account =
        AccountMother.checking()
            .withOpeningBalance(new BigDecimal("100.00"))
            .withOpeningBalanceDate(LocalDate.of(2026, 1, 1))
            .build();
    transactionRepository.save(
        transactionOn(
            LocalDate.of(2026, 1, 5),
            new BigDecimal("50.00"),
            CategoryType.INCOME,
            account.getId()));
    transactionRepository.save(
        transactionOn(
            LocalDate.of(2026, 1, 10),
            new BigDecimal("30.00"),
            CategoryType.EXPENSE,
            account.getId()));

    BigDecimal balance = query.balanceAsOf(account, LocalDate.of(2026, 1, 31));

    // 100 + 50 - 30 = 120
    assertThat(balance).isEqualByComparingTo("120.00");
  }

  @Test
  void balanceAsOfOnCreditCardAccountExpenseIncreasesAndIncomeDecreasesOwedAmount() {
    Account creditCard =
        AccountMother.creditCard()
            .withName("Nubank")
            .withOpeningBalance(new BigDecimal("200.00"))
            .withOpeningBalanceDate(LocalDate.of(2026, 1, 1))
            .build();
    transactionRepository.save(
        transactionOn(
            LocalDate.of(2026, 1, 5),
            new BigDecimal("75.00"),
            CategoryType.EXPENSE,
            creditCard.getId()));
    transactionRepository.save(
        transactionOn(
            LocalDate.of(2026, 1, 10),
            new BigDecimal("25.00"),
            CategoryType.INCOME,
            creditCard.getId()));

    BigDecimal balance = query.balanceAsOf(creditCard, LocalDate.of(2026, 1, 31));

    // 200 (owed) + 75 (expense increases owed) - 25 (income/refund decreases owed) = 250
    assertThat(balance).isEqualByComparingTo("250.00");
  }

  @Test
  void balanceAsOfExcludesTransactionsAfterAsOfDate() {
    Account account =
        AccountMother.checking()
            .withOpeningBalance(new BigDecimal("100.00"))
            .withOpeningBalanceDate(LocalDate.of(2026, 1, 1))
            .build();
    transactionRepository.save(
        transactionOn(
            LocalDate.of(2026, 2, 1),
            new BigDecimal("999.00"),
            CategoryType.INCOME,
            account.getId()));

    BigDecimal balance = query.balanceAsOf(account, LocalDate.of(2026, 1, 31));

    assertThat(balance).isEqualByComparingTo("100.00");
  }

  @Test
  void balanceAsOfIncludesTransactionsOnTheAsOfDateItself() {
    Account account =
        AccountMother.checking()
            .withOpeningBalance(new BigDecimal("100.00"))
            .withOpeningBalanceDate(LocalDate.of(2026, 1, 1))
            .build();
    transactionRepository.save(
        transactionOn(
            LocalDate.of(2026, 1, 31),
            new BigDecimal("15.00"),
            CategoryType.INCOME,
            account.getId()));

    BigDecimal balance = query.balanceAsOf(account, LocalDate.of(2026, 1, 31));

    assertThat(balance).isEqualByComparingTo("115.00");
  }

  @Test
  void balanceAsOfExcludesTransactionsOnOtherAccounts() {
    Account account =
        AccountMother.checking()
            .withOpeningBalance(new BigDecimal("100.00"))
            .withOpeningBalanceDate(LocalDate.of(2026, 1, 1))
            .build();
    transactionRepository.save(
        transactionOn(
            LocalDate.of(2026, 1, 5),
            new BigDecimal("500.00"),
            CategoryType.INCOME,
            UUID.randomUUID()));

    BigDecimal balance = query.balanceAsOf(account, LocalDate.of(2026, 1, 31));

    assertThat(balance).isEqualByComparingTo("100.00");
  }

  @Test
  void balanceAsOfOnAssetToAssetTransferDecreasesSourceAndIncreasesDestination() {
    Account checking =
        AccountMother.checking()
            .withOpeningBalance(new BigDecimal("100.00"))
            .withOpeningBalanceDate(LocalDate.of(2026, 1, 1))
            .build();
    Account savings =
        AccountMother.savings()
            .withOpeningBalance(new BigDecimal("50.00"))
            .withOpeningBalanceDate(LocalDate.of(2026, 1, 1))
            .build();
    transferRepository.save(
        transferOn(
            LocalDate.of(2026, 1, 10), new BigDecimal("30.00"), checking.getId(), savings.getId()));

    BigDecimal checkingBalance = query.balanceAsOf(checking, LocalDate.of(2026, 1, 31));
    BigDecimal savingsBalance = query.balanceAsOf(savings, LocalDate.of(2026, 1, 31));

    // Source decreases: 100 - 30 = 70. Destination (asset) increases: 50 + 30 = 80.
    assertThat(checkingBalance).isEqualByComparingTo("70.00");
    assertThat(savingsBalance).isEqualByComparingTo("80.00");
  }

  @Test
  void balanceAsOfOnAssetToCreditCardTransferDecreasesSourceAndDecreasesDestinationOwedAmount() {
    Account checking =
        AccountMother.checking()
            .withOpeningBalance(new BigDecimal("200.00"))
            .withOpeningBalanceDate(LocalDate.of(2026, 1, 1))
            .build();
    Account creditCard =
        AccountMother.creditCard()
            .withName("Nubank")
            .withOpeningBalance(new BigDecimal("150.00"))
            .withOpeningBalanceDate(LocalDate.of(2026, 1, 1))
            .build();
    transferRepository.save(
        transferOn(
            LocalDate.of(2026, 1, 10),
            new BigDecimal("100.00"),
            checking.getId(),
            creditCard.getId()));

    BigDecimal checkingBalance = query.balanceAsOf(checking, LocalDate.of(2026, 1, 31));
    BigDecimal creditCardBalance = query.balanceAsOf(creditCard, LocalDate.of(2026, 1, 31));

    // Source decreases: 200 - 100 = 100. Destination (credit card) owed amount decreases:
    // 150 - 100 = 50. No net-worth impact: -100 (asset) + 100 (liability reduction) = 0.
    assertThat(checkingBalance).isEqualByComparingTo("100.00");
    assertThat(creditCardBalance).isEqualByComparingTo("50.00");
  }

  @Test
  void balanceAsOfExcludesTransfersAfterAsOfDateAndOnOtherAccounts() {
    Account checking =
        AccountMother.checking()
            .withOpeningBalance(new BigDecimal("100.00"))
            .withOpeningBalanceDate(LocalDate.of(2026, 1, 1))
            .build();
    Account savings =
        AccountMother.savings().withOpeningBalanceDate(LocalDate.of(2026, 1, 1)).build();
    transferRepository.save(
        transferOn(
            LocalDate.of(2026, 2, 1), new BigDecimal("999.00"), checking.getId(), savings.getId()));
    transferRepository.save(
        transferOn(
            LocalDate.of(2026, 1, 5),
            new BigDecimal("40.00"),
            UUID.randomUUID(),
            UUID.randomUUID()));

    BigDecimal balance = query.balanceAsOf(checking, LocalDate.of(2026, 1, 31));

    assertThat(balance).isEqualByComparingTo("100.00");
  }

  @Test
  void balanceAsOfOnAnInvestmentAccountIsZeroUntilSnapshotsExist() {
    // No snapshots yet, and the account has no opening balance to start from. Transfers pointing
    // at it don't contribute - only snapshots do.
    Account investment = AccountMother.investment().build();
    holdingIn(investment, "Tesouro Selic");
    transferRepository.save(
        transferOn(
            LocalDate.of(2026, 2, 1),
            new BigDecimal("500.00"),
            UUID.randomUUID(),
            investment.getId()));

    BigDecimal balance = query.balanceAsOf(investment, LocalDate.of(2026, 3, 1));

    assertThat(balance).isEqualByComparingTo("0");
  }

  @Test
  void balanceAsOfOnAnInvestmentAccountSumsItsProductsLatestSnapshots() {
    Account investment = AccountMother.investment().build();
    InvestmentHolding selic = holdingIn(investment, "Tesouro Selic");
    InvestmentHolding fund = holdingIn(investment, "Fund");
    snapshot(selic, LocalDate.of(2026, 1, 31), "1000.00");
    snapshot(selic, LocalDate.of(2026, 2, 28), "1100.00");
    snapshot(fund, LocalDate.of(2026, 1, 31), "250.50");

    BigDecimal balance = query.balanceAsOf(investment, LocalDate.of(2026, 3, 1));

    // Latest per product, not every snapshot: 1100 + 250.50.
    assertThat(balance).isEqualByComparingTo("1350.50");
  }

  @Test
  void balanceAsOfOnAnInvestmentAccountIgnoresSnapshotsAfterTheDateAndOtherAccountsProducts() {
    Account investment = AccountMother.investment().build();
    Account otherInvestment = AccountMother.investment().withName("Other broker").build();
    InvestmentHolding selic = holdingIn(investment, "Tesouro Selic");
    InvestmentHolding foreign = holdingIn(otherInvestment, "Foreign");
    snapshot(selic, LocalDate.of(2026, 1, 31), "1000.00");
    snapshot(selic, LocalDate.of(2026, 3, 31), "9999.00");
    snapshot(foreign, LocalDate.of(2026, 1, 31), "777.00");

    BigDecimal balance = query.balanceAsOf(investment, LocalDate.of(2026, 2, 15));

    assertThat(balance).isEqualByComparingTo("1000.00");
  }

  @Test
  void balanceAsOfOnAnInvestmentAccountCountsAZeroedProductAsNothing() {
    Account investment = AccountMother.investment().build();
    InvestmentHolding sold = holdingIn(investment, "Sold");
    snapshot(sold, LocalDate.of(2026, 1, 31), "500.00");
    snapshot(sold, LocalDate.of(2026, 2, 28), "0.00");

    BigDecimal balance = query.balanceAsOf(investment, LocalDate.of(2026, 3, 1));

    assertThat(balance).isEqualByComparingTo("0");
  }

  @Test
  void aSellIntoCheckingRaisesCheckingWithoutTouchingTheInvestmentSideBalance() {
    Account checking =
        AccountMother.checking()
            .withOpeningBalance(new BigDecimal("100.00"))
            .withOpeningBalanceDate(LocalDate.of(2026, 1, 1))
            .build();
    Account investment = AccountMother.investment().build();
    InvestmentHolding selic = holdingIn(investment, "Tesouro Selic");
    snapshot(selic, LocalDate.of(2026, 1, 31), "1000.00");
    transferRepository.save(
        TransferMother.transfer()
            .withDate(LocalDate.of(2026, 2, 10))
            .withFromAccountId(investment.getId())
            .withToAccountId(checking.getId())
            .withAmount(new BigDecimal("400.00"))
            .build());

    assertThat(query.balanceAsOf(checking, LocalDate.of(2026, 2, 28)))
        .isEqualByComparingTo("500.00");
    // Snapshots stay the sole source of value: the sell doesn't change the investment side.
    assertThat(query.balanceAsOf(investment, LocalDate.of(2026, 2, 28)))
        .isEqualByComparingTo("1000.00");
  }

  @Test
  void balancesAsOfGivesEachAccountItsOwnBalanceAcrossLedgerAndInvestmentAccounts() {
    Account checking =
        AccountMother.checking()
            .withOpeningBalance(new BigDecimal("100.00"))
            .withOpeningBalanceDate(LocalDate.of(2026, 1, 1))
            .build();
    Account creditCard =
        AccountMother.creditCard()
            .withName("Nubank")
            .withOpeningBalance(new BigDecimal("200.00"))
            .withOpeningBalanceDate(LocalDate.of(2026, 1, 1))
            .build();
    Account investment = AccountMother.investment().build();
    transactionRepository.save(
        transactionOn(
            LocalDate.of(2026, 1, 5),
            new BigDecimal("30.00"),
            CategoryType.EXPENSE,
            checking.getId()));
    transferRepository.save(
        transferOn(
            LocalDate.of(2026, 1, 6),
            new BigDecimal("80.00"),
            checking.getId(),
            creditCard.getId()));
    snapshot(holdingIn(investment, "Tesouro Selic"), LocalDate.of(2026, 1, 31), "1000.00");

    var balances =
        query.balancesAsOf(List.of(checking, creditCard, investment), LocalDate.of(2026, 2, 1));

    // 100 - 30 - 80; 200 - 80; the latest snapshot.
    assertThat(balances.get(checking.getId())).isEqualByComparingTo("-10.00");
    assertThat(balances.get(creditCard.getId())).isEqualByComparingTo("120.00");
    assertThat(balances.get(investment.getId())).isEqualByComparingTo("1000.00");
    assertThat(balances)
        .containsEntry(checking.getId(), query.balanceAsOf(checking, LocalDate.of(2026, 2, 1)));
  }

  @Test
  void balancesAsOfOfNoAccountsIsEmpty() {
    assertThat(query.balancesAsOf(List.of(), LocalDate.of(2026, 2, 1))).isEmpty();
  }

  @Test
  void balancesAsOfKeepsEveryInvestmentAccountsHoldingsApart() {
    Account first = AccountMother.investment().withName("First Broker").build();
    Account second = AccountMother.investment().withName("Second Broker").build();
    Account empty = AccountMother.investment().withName("Empty Broker").build();
    InvestmentHolding open = holdingIn(first, "Open");
    InvestmentHolding closed = holdingIn(first, "Closed");
    holdingIn(first, "Never valued");
    InvestmentHolding other = holdingIn(second, "Other");
    snapshot(open, LocalDate.of(2026, 1, 31), "100.10");
    snapshot(closed, LocalDate.of(2026, 1, 31), "50.05");
    snapshot(closed, LocalDate.of(2026, 3, 31), "0.00");
    closed.close(LocalDate.of(2026, 3, 31));
    snapshot(other, LocalDate.of(2026, 1, 31), "7.00");
    List<Account> accounts = List.of(first, second, empty);

    assertThat(query.balancesAsOf(accounts, LocalDate.of(2026, 2, 28)))
        .containsExactlyInAnyOrderEntriesOf(
            Map.of(
                first.getId(), new BigDecimal("150.15"),
                second.getId(), new BigDecimal("7.00"),
                empty.getId(), new BigDecimal("0.00")));
    assertThat(query.balancesAsOf(accounts, LocalDate.of(2026, 4, 30)))
        .containsEntry(first.getId(), new BigDecimal("100.10"));
    assertThat(query.balancesAsOf(accounts, LocalDate.of(2025, 12, 31)))
        .containsEntry(first.getId(), new BigDecimal("0.00"))
        .containsEntry(second.getId(), new BigDecimal("0.00"));
  }
}
