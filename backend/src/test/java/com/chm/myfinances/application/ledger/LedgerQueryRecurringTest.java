package com.chm.myfinances.application.ledger;

import static org.assertj.core.api.Assertions.assertThat;

import com.chm.myfinances.domain.recurringtemplate.RecurringTemplateVersion;
import com.chm.myfinances.domain.transaction.Transaction;
import com.chm.myfinances.domain.transfer.Transfer;
import com.chm.myfinances.testsupport.fakes.FakeRecurringTemplateVersionRepository;
import com.chm.myfinances.testsupport.fakes.FakeTransactionRepository;
import com.chm.myfinances.testsupport.fakes.FakeTransferRepository;
import com.chm.myfinances.testsupport.mothers.RecurringTemplateVersionMother;
import com.chm.myfinances.testsupport.mothers.TransactionMother;
import com.chm.myfinances.testsupport.mothers.TransferMother;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/**
 * F043: the template behind each confirmed-from-template row, and the split that moves those rows
 * out of the list.
 */
class LedgerQueryRecurringTest {

  private static final LocalDate MARCH = LocalDate.of(2026, 3, 10);

  private final FakeTransactionRepository transactionRepository = new FakeTransactionRepository();
  private final FakeTransferRepository transferRepository = new FakeTransferRepository();
  private final FakeRecurringTemplateVersionRepository versionRepository =
      new FakeRecurringTemplateVersionRepository();
  private final LedgerQuery query =
      new LedgerQuery(transactionRepository, transferRepository, versionRepository);

  private RecurringTemplateVersion version() {
    return versionRepository.save(RecurringTemplateVersionMother.version().build());
  }

  private Transaction confirmed(
      RecurringTemplateVersion version, LocalDate date, String description) {
    return transactionRepository.save(
        TransactionMother.expense()
            .withDate(date)
            .withDescription(description)
            .withRecurringTemplateVersionId(version.getId())
            .build());
  }

  private Transaction handEntered(LocalDate date) {
    return transactionRepository.save(TransactionMother.expense().withDate(date).build());
  }

  @Test
  void namesTheTemplateOfEveryTransactionConfirmedFromOne() {
    RecurringTemplateVersion rent = version();
    // A stopped template keeps its versions, so nothing here depends on it being active.
    RecurringTemplateVersion stopped = version();
    confirmed(rent, MARCH, "Rent");
    confirmed(stopped, MARCH.plusDays(1), "Old gym");
    handEntered(MARCH);
    transferRepository.save(TransferMother.transfer().withDate(MARCH).build());

    Ledger ledger = query.find(LedgerFilter.none());

    assertThat(ledger.recurringTemplateIdByVersionId())
        .isEqualTo(
            Map.of(rent.getId(), rent.getTemplateId(), stopped.getId(), stopped.getTemplateId()));
    assertThat(ledger.entries()).hasSize(4);
    assertThat(ledger.recurringConfirmed()).isEmpty();
  }

  @Test
  void aVersionIdWithNoVersionResolvesToNoTemplate() {
    transactionRepository.save(
        TransactionMother.expense()
            .withDate(MARCH)
            .withRecurringTemplateVersionId(UUID.randomUUID())
            .build());

    assertThat(query.find(LedgerFilter.none()).recurringTemplateIdByVersionId()).isEmpty();
  }

  @Test
  void splittingMovesTheConfirmedRowsOutOfTheListOldestFirstThenByDescription() {
    RecurringTemplateVersion version = version();
    Transaction late = confirmed(version, MARCH.plusDays(3), "Internet");
    Transaction sameDaySecond = confirmed(version, MARCH, "água");
    Transaction sameDayThird = confirmed(version, MARCH, "Rent");
    Transaction sameDayFirst = confirmed(version, MARCH, "Aluguel");
    Transaction byHand = handEntered(MARCH);
    Transfer transfer = transferRepository.save(TransferMother.transfer().withDate(MARCH).build());

    Ledger ledger = query.find(LedgerFilter.none(), true);

    assertThat(ledger.recurringConfirmed())
        .extracting(LedgerEntry::id)
        .containsExactly(
            sameDaySecond.getId(), sameDayFirst.getId(), sameDayThird.getId(), late.getId());
    assertThat(ledger.entries())
        .extracting(LedgerEntry::id)
        .containsExactlyInAnyOrder(byHand.getId(), transfer.getId());
  }

  @Test
  void splittingLeavesTheSummaryTheTruncationAndTheDayTotalsAsTheyWere() {
    RecurringTemplateVersion version = version();
    confirmed(version, MARCH, "Rent");
    handEntered(MARCH.minusDays(1));

    Ledger unsplit = query.find(LedgerFilter.none());
    Ledger split = query.find(LedgerFilter.none(), true);

    assertThat(split.summary()).isEqualTo(unsplit.summary());
    assertThat(split.truncated()).isEqualTo(unsplit.truncated());
    // MARCH has no row left in the list, and still has its total.
    assertThat(split.dayTotals()).hasSize(2).isEqualTo(unsplit.dayTotals());
    assertThat(split.recurringConfirmed()).hasSize(1);
    assertThat(split.entries()).hasSize(1);
  }

  @Test
  void theCapCountsTheRowsThatTheSplitMovesOut() {
    RecurringTemplateVersion version = version();
    for (int i = 0; i < LedgerQuery.MAX_ENTRIES; i++) {
      confirmed(version, MARCH, "Rent");
    }
    handEntered(MARCH.minusDays(1));

    Ledger ledger = query.find(LedgerFilter.none(), true);

    assertThat(ledger.truncated()).isTrue();
    assertThat(ledger.recurringConfirmed()).hasSize(LedgerQuery.MAX_ENTRIES);
    assertThat(ledger.entries()).isEmpty();
  }

  @Test
  void theConfirmedNetIsIncomeMinusExpenseOfTheRecurringRowsOnly() {
    RecurringTemplateVersion version = version();
    confirmed(version, MARCH, "Rent");
    transactionRepository.save(
        TransactionMother.income()
            .withDate(MARCH)
            .withAmount(new BigDecimal("500.00"))
            .withRecurringTemplateVersionId(version.getId())
            .build());
    handEntered(MARCH);

    assertThat(query.find(LedgerFilter.none(), true).recurringConfirmedNet())
        .isEqualByComparingTo("457.50");
    assertThat(query.find(LedgerFilter.none()).recurringConfirmedNet()).isEqualByComparingTo("0");
  }

  @Test
  void theConfirmedNetCoversTheRowsTheCapLeftOut() {
    RecurringTemplateVersion version = version();
    for (int i = 0; i <= LedgerQuery.MAX_ENTRIES; i++) {
      confirmed(version, MARCH, "Rent");
    }

    assertThat(query.find(LedgerFilter.none(), true).recurringConfirmedNet())
        .isEqualByComparingTo("-42542.50");
  }
}
