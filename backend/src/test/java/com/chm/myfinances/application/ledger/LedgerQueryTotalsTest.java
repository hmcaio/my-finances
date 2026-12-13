package com.chm.myfinances.application.ledger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

import com.chm.myfinances.domain.transaction.Transaction;
import com.chm.myfinances.testsupport.fakes.FakeRecurringTemplateVersionRepository;
import com.chm.myfinances.testsupport.fakes.FakeTransactionRepository;
import com.chm.myfinances.testsupport.fakes.FakeTransferRepository;
import com.chm.myfinances.testsupport.mothers.TransactionMother;
import com.chm.myfinances.testsupport.mothers.TransferMother;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/**
 * The Ledger's own figures (F045, ADR 0038): the summary without rows, and one total per day shown,
 * each over the day's whole filtered scope.
 */
class LedgerQueryTotalsTest {

  private static final LocalDate MARCH = LocalDate.of(2026, 3, 10);

  private final FakeTransactionRepository transactionRepository = new FakeTransactionRepository();
  private final FakeTransferRepository transferRepository = new FakeTransferRepository();
  private final LedgerQuery query =
      new LedgerQuery(
          transactionRepository, transferRepository, new FakeRecurringTemplateVersionRepository());

  private Transaction save(TransactionMother mother, String amount, LocalDate date) {
    return transactionRepository.save(
        mother.withAmount(new BigDecimal(amount)).withDate(date).build());
  }

  private void transferOn(LocalDate date) {
    transferRepository.save(TransferMother.transfer().withDate(date).build());
  }

  @Test
  void summaryEqualsTheSummaryOfFindForEveryKindOfFilter() {
    Transaction expense =
        save(TransactionMother.expense().withDescription("Weekly groceries"), "42.50", MARCH);
    save(TransactionMother.expense().withDescription("Rent"), "900.00", MARCH.minusDays(3));
    save(TransactionMother.income(), "3000.00", MARCH.minusDays(1));
    transferOn(MARCH);

    List<LedgerFilter> filters =
        List.of(
            LedgerFilter.none(),
            filter(LedgerEntryType.INCOME),
            filter(LedgerEntryType.EXPENSE),
            filter(LedgerEntryType.TRANSFER),
            new LedgerFilter(null, null, null, Set.of(expense.getAccountId()), null, null, null),
            new LedgerFilter(null, null, null, null, Set.of(expense.getCategoryId()), null, null),
            new LedgerFilter(
                null, null, null, null, null, Set.of(expense.getPaymentMethodId()), null),
            new LedgerFilter(null, null, null, null, null, null, "groceries"),
            new LedgerFilter(MARCH, MARCH, null, null, null, null, null));

    for (LedgerFilter filter : filters) {
      assertThat(query.summary(filter))
          .as(filter.toString())
          .isEqualTo(query.find(filter).summary());
    }
    assertThat(query.summary(LedgerFilter.none()).net()).isEqualTo(new BigDecimal("2057.50"));
  }

  @Test
  void aDayTotalPerShownDateWithATransactionNewestFirst() {
    save(TransactionMother.expense(), "10.00", MARCH.minusDays(2));
    save(TransactionMother.income(), "100.00", MARCH);
    save(TransactionMother.expense(), "30.00", MARCH);

    assertThat(query.find(LedgerFilter.none()).dayTotals())
        .containsExactly(
            day(MARCH, "100.00", "30.00", "70.00"),
            day(MARCH.minusDays(2), "0.00", "10.00", "-10.00"));
  }

  @Test
  void transfersNeverCountAndADayWithOnlyTransfersHasNoTotal() {
    save(TransactionMother.expense(), "5.00", MARCH);
    transferOn(MARCH);
    transferOn(MARCH.minusDays(1));

    assertThat(query.find(LedgerFilter.none()).dayTotals())
        .containsExactly(day(MARCH, "0.00", "5.00", "-5.00"));
  }

  @Test
  void theTotalsFollowTheFilter() {
    save(TransactionMother.income(), "100.00", MARCH);
    save(TransactionMother.expense(), "30.00", MARCH);

    assertThat(query.find(filter(LedgerEntryType.INCOME)).dayTotals())
        .containsExactly(day(MARCH, "100.00", "0.00", "100.00"));
    assertThat(query.find(filter(LedgerEntryType.TRANSFER)).dayTotals()).isEmpty();
  }

  @Test
  void aDayCutByTheCapStillTotalsAllOfItsTransactions() {
    for (int i = 0; i < LedgerQuery.MAX_ENTRIES - 1; i++) {
      save(TransactionMother.expense(), "1.00", MARCH);
    }
    for (int i = 0; i < 5; i++) {
      save(TransactionMother.expense(), "2.00", MARCH.minusDays(1));
    }
    save(TransactionMother.expense(), "7.00", MARCH.minusDays(2));

    Ledger ledger = query.find(LedgerFilter.none());

    assertThat(ledger.truncated()).isTrue();
    assertThat(ledger.dayTotals())
        .extracting(LedgerDayTotal::date, LedgerDayTotal::expense)
        .containsExactly(
            tuple(MARCH, new BigDecimal("999.00")),
            tuple(MARCH.minusDays(1), new BigDecimal("10.00")));
  }

  @Test
  void onlyTheFilteredAccountsTransactionsCountInItsDays() {
    UUID account = UUID.randomUUID();
    save(TransactionMother.expense().withAccountId(account), "4.00", MARCH);
    save(TransactionMother.expense(), "50.00", MARCH);

    LedgerFilter filter = new LedgerFilter(null, null, null, Set.of(account), null, null, null);

    assertThat(query.find(filter).dayTotals()).containsExactly(day(MARCH, "0.00", "4.00", "-4.00"));
  }

  private static LedgerFilter filter(LedgerEntryType type) {
    return new LedgerFilter(null, null, type, null, null, null, null);
  }

  private static LedgerDayTotal day(LocalDate date, String income, String expense, String net) {
    return new LedgerDayTotal(
        date, new BigDecimal(income), new BigDecimal(expense), new BigDecimal(net));
  }
}
