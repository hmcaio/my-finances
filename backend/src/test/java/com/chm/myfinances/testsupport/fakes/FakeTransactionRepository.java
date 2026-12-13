package com.chm.myfinances.testsupport.fakes;

import com.chm.myfinances.application.shared.ListOrder;
import com.chm.myfinances.domain.category.CategoryType;
import com.chm.myfinances.domain.transaction.FuelDetails;
import com.chm.myfinances.domain.transaction.Transaction;
import com.chm.myfinances.domain.transaction.TransactionDescriptionSuggestion;
import com.chm.myfinances.domain.transaction.TransactionFilter;
import com.chm.myfinances.domain.transaction.TransactionRepository;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;

/**
 * In-memory test double for {@link TransactionRepository}, shared across application-service tests
 * (same spirit as {@link FakeIdGenerator}). Implements real filtering/sorting/paging semantics -
 * not a stub - so {@code TransactionServiceTest}/{@code AccountBalanceQueryTest} can assert on
 * actual filter/pagination behavior without a database.
 */
public final class FakeTransactionRepository extends InMemoryRepository<Transaction>
    implements TransactionRepository {

  private static final Comparator<Transaction> NEWEST_FIRST =
      Comparator.comparing(Transaction::getDate)
          .reversed()
          .thenComparing(
              Transaction::getCreatedAt, Comparator.nullsLast(Comparator.<Instant>reverseOrder()))
          .thenComparing(t -> t.getId().toString(), Comparator.reverseOrder());

  public FakeTransactionRepository() {
    super(Transaction::getId);
  }

  @Override
  public Page<Transaction> findAll(TransactionFilter filter, Pageable pageable) {
    List<Transaction> filtered =
        values().stream()
            .filter(t -> filter.dateFrom() == null || !t.getDate().isBefore(filter.dateFrom()))
            .filter(t -> filter.dateTo() == null || !t.getDate().isAfter(filter.dateTo()))
            .filter(
                t ->
                    filter.categoryIds().isEmpty()
                        || filter.categoryIds().contains(t.getCategoryId()))
            .filter(
                t ->
                    filter.accountIds().isEmpty() || filter.accountIds().contains(t.getAccountId()))
            .filter(
                t ->
                    filter.paymentMethodIds().isEmpty()
                        || filter.paymentMethodIds().contains(t.getPaymentMethodId()))
            .filter(t -> filter.type() == null || t.getType() == filter.type())
            .filter(t -> !filter.hasSearchText() || matchesSearch(t, filter.searchText()))
            .sorted(NEWEST_FIRST)
            .toList();

    // Pageable.unpaged() (used by F006's BudgetReportQuery, which wants every matching
    // transaction rather than one page of them) has no offset/page size to apply - same
    // "return everything" behavior Spring Data JPA gives it for real.
    if (pageable.isUnpaged()) {
      return new PageImpl<>(filtered);
    }

    int start = (int) pageable.getOffset();
    int end = Math.min(start + pageable.getPageSize(), filtered.size());
    List<Transaction> pageContent =
        start >= filtered.size() ? List.of() : filtered.subList(start, end);
    return new PageImpl<>(pageContent, pageable, filtered.size());
  }

  private static boolean matchesSearch(Transaction transaction, String searchText) {
    return FakeTextSearch.contains(transaction.getDescription(), searchText)
        || FakeTextSearch.contains(transaction.getAdditionalNotes(), searchText);
  }

  @Override
  public Map<CategoryType, BigDecimal> sumAmountByType(TransactionFilter filter) {
    return sumByType(findAll(filter, Pageable.unpaged()).stream());
  }

  @Override
  public Map<CategoryType, BigDecimal> sumRecurringAmountByType(TransactionFilter filter) {
    return sumByType(
        findAll(filter, Pageable.unpaged()).stream()
            .filter(t -> t.getRecurringTemplateVersionId() != null));
  }

  private static Map<CategoryType, BigDecimal> sumByType(Stream<Transaction> transactions) {
    return transactions.collect(
        Collectors.groupingBy(
            Transaction::getType,
            Collectors.reducing(BigDecimal.ZERO, Transaction::getAmount, BigDecimal::add)));
  }

  @Override
  public Map<LocalDate, Map<CategoryType, BigDecimal>> sumAmountByDateAndType(
      TransactionFilter filter, Set<LocalDate> dates) {
    return findAll(filter, Pageable.unpaged()).stream()
        .filter(t -> dates.contains(t.getDate()))
        .collect(
            Collectors.groupingBy(
                Transaction::getDate,
                Collectors.groupingBy(
                    Transaction::getType,
                    Collectors.reducing(
                        BigDecimal.ZERO, Transaction::getAmount, BigDecimal::add))));
  }

  @Override
  public List<Transaction> findByAccountIdOnOrBefore(UUID accountId, LocalDate asOfDate) {
    return values().stream()
        .filter(t -> t.getAccountId().equals(accountId) && !t.getDate().isAfter(asOfDate))
        .toList();
  }

  @Override
  public List<LocalDate> findDistinctDatesBetween(LocalDate from, LocalDate to) {
    return values().stream()
        .map(Transaction::getDate)
        .filter(date -> !date.isBefore(from) && !date.isAfter(to))
        .distinct()
        .toList();
  }

  @Override
  public boolean existsByCategoryId(UUID categoryId) {
    return values().stream().anyMatch(t -> t.getCategoryId().equals(categoryId));
  }

  @Override
  public boolean existsByAccountId(UUID accountId) {
    return values().stream().anyMatch(t -> t.getAccountId().equals(accountId));
  }

  @Override
  public boolean existsByFuelDetailsVehicleId(UUID vehicleId) {
    return values().stream()
        .anyMatch(
            t -> t.getFuelDetails() != null && t.getFuelDetails().vehicleId().equals(vehicleId));
  }

  @Override
  public boolean existsByInvestmentHoldingId(UUID holdingId) {
    return values().stream().anyMatch(t -> holdingId.equals(t.getInvestmentHoldingId()));
  }

  @Override
  public List<Transaction> findByCategoryIdAndDateRange(
      UUID categoryId, LocalDate from, LocalDate to) {
    return values().stream()
        .filter(t -> t.getCategoryId().equals(categoryId))
        .filter(t -> from == null || !t.getDate().isBefore(from))
        .filter(t -> to == null || !t.getDate().isAfter(to))
        .sorted(
            ListOrder.oldestFirst(
                Transaction::getDate, Transaction::getCreatedAt, Transaction::getId))
        .toList();
  }

  @Override
  public List<Transaction> findByVehicleId(UUID vehicleId, LocalDate from, LocalDate to) {
    return values().stream()
        .filter(t -> t.getFuelDetails() != null && t.getFuelDetails().vehicleId().equals(vehicleId))
        .filter(t -> from == null || !t.getDate().isBefore(from))
        .filter(t -> to == null || !t.getDate().isAfter(to))
        .sorted(
            ListOrder.oldestFirst(
                Transaction::getDate, Transaction::getCreatedAt, Transaction::getId))
        .toList();
  }

  @Override
  public BigDecimal sumAmountByCategoryAndDateRange(UUID categoryId, LocalDate from, LocalDate to) {
    return values().stream()
        .filter(t -> t.getCategoryId().equals(categoryId))
        .filter(t -> !t.getDate().isBefore(from) && !t.getDate().isAfter(to))
        .map(Transaction::getAmount)
        .reduce(BigDecimal.ZERO, BigDecimal::add);
  }

  @Override
  public Map<UUID, BigDecimal> sumExpenseAmountByCategoryForDateRange(
      LocalDate from, LocalDate to) {
    return values().stream()
        .filter(t -> t.getType() == CategoryType.EXPENSE)
        .filter(t -> !t.getDate().isBefore(from) && !t.getDate().isAfter(to))
        .collect(
            Collectors.groupingBy(
                Transaction::getCategoryId,
                Collectors.reducing(BigDecimal.ZERO, Transaction::getAmount, BigDecimal::add)));
  }

  @Override
  public List<TransactionDescriptionSuggestion> findDescriptionSuggestions(int limit) {
    // Mirrors TransactionJpaRepository.findDescriptionSuggestions: change them together.
    Map<List<Object>, Transaction> latest = new LinkedHashMap<>();
    values().stream()
        .filter(t -> t.getInvestmentHoldingId() == null)
        .sorted(NEWEST_FIRST)
        .forEach(
            t ->
                latest.putIfAbsent(
                    List.of(FakeTextSearch.fold(t.getDescription().strip()), t.getCategoryId()),
                    t));
    return latest.values().stream()
        .map(
            t -> {
              FuelDetails fuel = t.getFuelDetails();
              return new TransactionDescriptionSuggestion(
                  t.getDescription(),
                  t.getCategoryId(),
                  t.getAccountId(),
                  t.getPaymentMethodId(),
                  fuel == null ? null : fuel.vehicleId(),
                  fuel == null ? null : fuel.fuelType());
            })
        .limit(limit)
        .toList();
  }
}
