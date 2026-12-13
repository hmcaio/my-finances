package com.chm.myfinances.application.ledger;

import com.chm.myfinances.application.ledger.LedgerEntry.TransactionEntry;
import com.chm.myfinances.application.ledger.LedgerEntry.TransferEntry;
import com.chm.myfinances.application.shared.ListOrder;
import com.chm.myfinances.domain.category.CategoryType;
import com.chm.myfinances.domain.recurringtemplate.RecurringTemplateVersion;
import com.chm.myfinances.domain.recurringtemplate.RecurringTemplateVersionRepository;
import com.chm.myfinances.domain.transaction.TransactionFilter;
import com.chm.myfinances.domain.transaction.TransactionRepository;
import com.chm.myfinances.domain.transfer.TransferFilter;
import com.chm.myfinances.domain.transfer.TransferRepository;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Query object behind {@code GET /api/ledger} (F037): reads transactions and transfers through
 * their own repository ports and merges the two lists in memory, newest first. Read-only; the two
 * reads and the summary sums see one snapshot because the method is a single read-only transaction.
 *
 * <p>Each side is fetched with the page request {@code (0, MAX_ENTRIES + 1, date DESC, createdAt
 * DESC, id DESC)}, which guarantees the top {@code MAX_ENTRIES} of the merge are present; the
 * merged list is re-sorted and cut. The summary and the day totals are not computed from the
 * returned entries but by aggregates over the whole filtered scope, so they stay correct when the
 * list is truncated.
 *
 * <p>Filter semantics (spec): {@code type} INCOME/EXPENSE reads transactions only, TRANSFER reads
 * transfers only, and any {@code categoryIds} or {@code paymentMethodIds} exclude transfers (they
 * have neither) - so TRANSFER plus a category is a valid, empty request.
 */
@Service
public class LedgerQuery {

  /** Most rows the Ledger returns; one more than this matching sets {@code truncated}. */
  public static final int MAX_ENTRIES = 1000;

  /**
   * Date descending, then creation time descending across both kinds (F040: the order the user
   * entered same-day rows in; an entry with no {@code createdAt} sorts last), then transactions
   * before transfers, then id descending compared as the lower-case canonical string - which is how
   * Postgres orders {@code uuid} (bytewise), so the tie-break agrees with the repositories' own
   * {@code id DESC} page order.
   */
  private static final Comparator<LedgerEntry> NEWEST_FIRST =
      Comparator.comparing(LedgerEntry::date)
          .reversed()
          .thenComparing(
              LedgerEntry::createdAt, Comparator.nullsLast(Comparator.<Instant>reverseOrder()))
          .thenComparing(entry -> entry instanceof TransferEntry)
          .thenComparing(
              Comparator.comparing((LedgerEntry entry) -> entry.id().toString()).reversed());

  /** The Recurring section reads as a calendar (F043): oldest first, then by description. */
  private static final Comparator<LedgerEntry> CALENDAR_ORDER =
      Comparator.comparing(LedgerEntry::date)
          .thenComparing(LedgerQuery::description, ListOrder.byName())
          .thenComparing(entry -> entry.id().toString());

  private static final Pageable CAP_PLUS_ONE =
      PageRequest.of(
          0,
          MAX_ENTRIES + 1,
          Sort.by(Sort.Order.desc("date"), Sort.Order.desc("createdAt"), Sort.Order.desc("id")));

  private final TransactionRepository transactionRepository;
  private final TransferRepository transferRepository;

  private final RecurringTemplateVersionRepository versionRepository;

  public LedgerQuery(
      TransactionRepository transactionRepository,
      TransferRepository transferRepository,
      RecurringTemplateVersionRepository versionRepository) {
    this.transactionRepository = transactionRepository;
    this.transferRepository = transferRepository;
    this.versionRepository = versionRepository;
  }

  @Transactional(readOnly = true)
  public Ledger find(LedgerFilter filter) {
    return find(filter, false);
  }

  /**
   * {@link #find(LedgerFilter)}, and with {@code splitRecurring} the transactions confirmed from a
   * recurring template are returned in {@code recurringConfirmed} instead of {@code entries}
   * (F043). The split comes after the cut, so the cap, the summary and the day totals count them.
   */
  @Transactional(readOnly = true)
  public Ledger find(LedgerFilter filter, boolean splitRecurring) {
    List<LedgerEntry> merged = new ArrayList<>();

    if (readsTransactions(filter)) {
      transactionRepository
          .findAll(toTransactionFilter(filter), CAP_PLUS_ONE)
          .forEach(transaction -> merged.add(new TransactionEntry(transaction)));
    }
    if (readsTransfers(filter)) {
      transferRepository
          .findAll(toTransferFilter(filter), CAP_PLUS_ONE)
          .forEach(transfer -> merged.add(new TransferEntry(transfer)));
    }

    merged.sort(NEWEST_FIRST);
    boolean truncated = merged.size() > MAX_ENTRIES;
    List<LedgerEntry> entries =
        truncated ? List.copyOf(merged.subList(0, MAX_ENTRIES)) : List.copyOf(merged);
    List<LedgerEntry> listed = entries;
    List<LedgerEntry> recurringConfirmed = List.of();
    BigDecimal recurringConfirmedNet = summaryOf(Map.of()).net();
    if (splitRecurring) {
      recurringConfirmedNet = recurringNet(filter);
      listed = entries.stream().filter(entry -> !isRecurring(entry)).toList();
      recurringConfirmed =
          entries.stream().filter(LedgerQuery::isRecurring).sorted(CALENDAR_ORDER).toList();
    }
    return new Ledger(
        listed,
        summary(filter),
        truncated,
        dayTotals(filter, entries),
        recurringConfirmed,
        templateIdByVersionId(entries),
        recurringConfirmedNet);
  }

  private static boolean isRecurring(LedgerEntry entry) {
    return entry.recurringTemplateVersionId() != null;
  }

  private static String description(LedgerEntry entry) {
    return switch (entry) {
      case TransactionEntry transaction -> transaction.transaction().getDescription();
      case TransferEntry transfer -> transfer.transfer().getDescription();
    };
  }

  /** One read for the whole list; a version keeps its template after the template is stopped. */
  private Map<UUID, UUID> templateIdByVersionId(List<LedgerEntry> entries) {
    Set<UUID> versionIds =
        entries.stream()
            .filter(LedgerQuery::isRecurring)
            .map(LedgerEntry::recurringTemplateVersionId)
            .collect(Collectors.toSet());
    return versionRepository.findAllByIds(versionIds).stream()
        .collect(
            Collectors.toMap(
                RecurringTemplateVersion::getId, RecurringTemplateVersion::getTemplateId));
  }

  /** The {@link Ledger#summary} of {@code filter} without loading any row (F045). */
  @Transactional(readOnly = true)
  public LedgerSummary summary(LedgerFilter filter) {
    return summaryOf(
        readsTransactions(filter)
            ? transactionRepository.sumAmountByType(toTransactionFilter(filter))
            : Map.of());
  }

  private BigDecimal recurringNet(LedgerFilter filter) {
    return summaryOf(
            readsTransactions(filter)
                ? transactionRepository.sumRecurringAmountByType(toTransactionFilter(filter))
                : Map.of())
        .net();
  }

  /** Over every matching transaction of each date shown, including any the cap left out. */
  private List<LedgerDayTotal> dayTotals(LedgerFilter filter, List<LedgerEntry> entries) {
    if (!readsTransactions(filter)) {
      return List.of();
    }
    Set<LocalDate> dates = entries.stream().map(LedgerEntry::date).collect(Collectors.toSet());
    return transactionRepository
        .sumAmountByDateAndType(toTransactionFilter(filter), dates)
        .entrySet()
        .stream()
        .sorted(Map.Entry.comparingByKey(Comparator.reverseOrder()))
        .map(day -> dayTotal(day.getKey(), summaryOf(day.getValue())))
        .toList();
  }

  private static LedgerDayTotal dayTotal(LocalDate date, LedgerSummary sums) {
    return new LedgerDayTotal(date, sums.income(), sums.expense(), sums.net());
  }

  private static boolean readsTransactions(LedgerFilter filter) {
    return filter.type() != LedgerEntryType.TRANSFER;
  }

  private static boolean readsTransfers(LedgerFilter filter) {
    return filter.type() != LedgerEntryType.INCOME
        && filter.type() != LedgerEntryType.EXPENSE
        && filter.categoryIds().isEmpty()
        && filter.paymentMethodIds().isEmpty();
  }

  private static TransactionFilter toTransactionFilter(LedgerFilter filter) {
    CategoryType type = null;
    if (filter.type() == LedgerEntryType.INCOME) {
      type = CategoryType.INCOME;
    } else if (filter.type() == LedgerEntryType.EXPENSE) {
      type = CategoryType.EXPENSE;
    }
    return new TransactionFilter(
        filter.dateFrom(),
        filter.dateTo(),
        filter.categoryIds(),
        filter.accountIds(),
        filter.paymentMethodIds(),
        type,
        filter.searchText());
  }

  private static TransferFilter toTransferFilter(LedgerFilter filter) {
    return new TransferFilter(
        filter.dateFrom(), filter.dateTo(), filter.accountIds(), null, filter.searchText());
  }

  private static LedgerSummary summaryOf(Map<CategoryType, BigDecimal> totals) {
    BigDecimal income = totals.getOrDefault(CategoryType.INCOME, BigDecimal.ZERO).setScale(2);
    BigDecimal expense = totals.getOrDefault(CategoryType.EXPENSE, BigDecimal.ZERO).setScale(2);
    return new LedgerSummary(income, expense, income.subtract(expense));
  }
}
