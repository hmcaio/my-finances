package com.chm.myfinances.application.networth;

import static org.assertj.core.api.Assertions.assertThat;

import com.chm.myfinances.application.account.AccountBalanceQuery;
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

/**
 * Tests for {@link NetWorthQuery#changeAsOf} (F045 spec): the change against the previous month's
 * last day, with {@code null} for "no comparison" rather than a zero (ADR 0038).
 */
class NetWorthQueryChangeTest {

  private static final LocalDate TODAY = LocalDate.of(2026, 6, 15);
  private static final LocalDate JANUARY_FIRST = LocalDate.of(2026, 1, 1);

  private final FakeAccountRepository accountRepository = new FakeAccountRepository();
  private final FakeTransactionRepository transactionRepository = new FakeTransactionRepository();
  private final FakeTransferRepository transferRepository = new FakeTransferRepository();
  private final FakeInvestmentHoldingRepository holdingRepository =
      new FakeInvestmentHoldingRepository();
  private final FakeInvestmentSnapshotRepository snapshotRepository =
      new FakeInvestmentSnapshotRepository();
  private final NetWorthQuery query =
      new NetWorthQuery(
          accountRepository,
          new AccountBalanceQuery(
              new FakeAccountLedgerActivity(transactionRepository, transferRepository),
              holdingRepository,
              new LatestInvestmentSnapshotQuery(snapshotRepository, holdingRepository)),
          new FakeAccountLedgerActivity(transactionRepository, transferRepository),
          transactionRepository,
          transferRepository,
          holdingRepository,
          snapshotRepository,
          TestClocks.fixedAtStartOf(TODAY));

  private static BigDecimal bd(String value) {
    return new BigDecimal(value);
  }

  private Account checking(String openingBalance, LocalDate opened) {
    return accountRepository.save(
        AccountMother.checking()
            .withOpeningBalance(bd(openingBalance))
            .withOpeningBalanceDate(opened)
            .build());
  }

  private Account creditCard(String owed) {
    return accountRepository.save(
        AccountMother.creditCard()
            .withOpeningBalance(bd(owed))
            .withOpeningBalanceDate(JANUARY_FIRST)
            .build());
  }

  private void record(Account account, CategoryType type, String amount, LocalDate date) {
    transactionRepository.save(
        (type == CategoryType.INCOME ? TransactionMother.income() : TransactionMother.expense())
            .withAccountId(account.getId())
            .withType(type)
            .withAmount(bd(amount))
            .withDate(date)
            .build());
  }

  @Test
  void comparesWithTheLastDayOfThePreviousMonth() {
    checking("100.00", LocalDate.of(2025, 1, 1));

    assertThat(query.changeAsOf(TODAY).comparedTo()).isEqualTo(LocalDate.of(2026, 5, 31));
    assertThat(query.changeAsOf(LocalDate.of(2026, 1, 10)).comparedTo())
        .isEqualTo(LocalDate.of(2025, 12, 31));
  }

  @Test
  void aRiseHasAPositiveAmountAndPercent() {
    Account account = checking("1000.00", JANUARY_FIRST);
    record(account, CategoryType.INCOME, "89.00", LocalDate.of(2026, 6, 2));

    NetWorthChange change = query.changeAsOf(TODAY);

    assertThat(change.amount()).isEqualTo(bd("89.00"));
    assertThat(change.percent()).isEqualTo(bd("8.9"));
  }

  @Test
  void aFallHasANegativeAmountAndPercent() {
    Account account = checking("1000.00", JANUARY_FIRST);
    record(account, CategoryType.EXPENSE, "125.00", LocalDate.of(2026, 6, 2));

    NetWorthChange change = query.changeAsOf(TODAY);

    assertThat(change.amount()).isEqualTo(bd("-125.00"));
    assertThat(change.percent()).isEqualTo(bd("-12.5"));
  }

  @Test
  void aNegativePreviousValueKeepsTheSignOfTheChange() {
    Account card = creditCard("100.00");
    // A card income is a refund: it lowers what is owed.
    record(card, CategoryType.INCOME, "50.00", LocalDate.of(2026, 6, 2));

    NetWorthChange change = query.changeAsOf(TODAY);

    assertThat(change.amount()).isEqualTo(bd("50.00"));
    assertThat(change.percent()).isEqualTo(bd("50.0"));
  }

  @Test
  void aPreviousValueOfZeroHasNoPercent() {
    Account account = checking("0.00", JANUARY_FIRST);
    record(account, CategoryType.INCOME, "40.00", LocalDate.of(2026, 6, 2));

    NetWorthChange change = query.changeAsOf(TODAY);

    assertThat(change.amount()).isEqualTo(bd("40.00"));
    assertThat(change.percent()).isNull();
  }

  @Test
  void thePercentRoundsHalfUpToOneDecimal() {
    Account account = checking("2000.00", JANUARY_FIRST);
    record(account, CategoryType.INCOME, "1.00", LocalDate.of(2026, 6, 2));

    assertThat(query.changeAsOf(TODAY).percent()).isEqualTo(bd("0.1"));
  }

  @Test
  void thereIsNoChangeWhenTheSeriesStartsAfterTheComparedDate() {
    checking("500.00", LocalDate.of(2026, 6, 1));

    assertThat(query.changeAsOf(TODAY)).isNull();
  }

  @Test
  void thereIsNoChangeWithoutAnyAccount() {
    assertThat(query.changeAsOf(TODAY)).isNull();
  }

  @Test
  void anAccountOpenedOnTheComparedDateIsAlreadyInTheSeries() {
    checking("500.00", LocalDate.of(2026, 5, 31));

    assertThat(query.changeAsOf(TODAY).amount()).isEqualTo(bd("0.00"));
  }

  @Test
  void aSnapshotStartsTheSeriesForAnInvestmentOnlyUser() {
    Account broker = accountRepository.save(AccountMother.investment().build());
    InvestmentHolding holding =
        holdingRepository.save(
            InvestmentHoldingMother.holding().withAccountId(broker.getId()).build());
    snapshotRepository.save(
        InvestmentSnapshot.create(
            UUID.randomUUID(), holding.getId(), LocalDate.of(2026, 3, 1), bd("1000.00")));
    snapshotRepository.save(
        InvestmentSnapshot.create(
            UUID.randomUUID(), holding.getId(), LocalDate.of(2026, 6, 1), bd("1100.00")));

    assertThat(query.changeAsOf(TODAY).percent()).isEqualTo(bd("10.0"));
  }
}
