package com.chm.myfinances.testsupport.fakes;

import com.chm.myfinances.domain.transfer.Transfer;
import com.chm.myfinances.domain.transfer.TransferDescriptionSuggestion;
import com.chm.myfinances.domain.transfer.TransferFilter;
import com.chm.myfinances.domain.transfer.TransferRepository;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;

/**
 * In-memory test double for {@link TransferRepository}, shared across application-service tests
 * (same spirit as {@code FakeTransactionRepository}). Implements real filtering/sorting/paging
 * semantics - not a stub - including {@code accountId} matching either side of the transfer (PRD
 * S6.9).
 */
public final class FakeTransferRepository extends InMemoryRepository<Transfer>
    implements TransferRepository {

  private static final Comparator<Transfer> NEWEST_FIRST =
      Comparator.comparing(Transfer::getDate)
          .reversed()
          .thenComparing(
              Transfer::getCreatedAt, Comparator.nullsLast(Comparator.<Instant>reverseOrder()))
          .thenComparing(t -> t.getId().toString(), Comparator.reverseOrder());

  public FakeTransferRepository() {
    super(Transfer::getId);
  }

  @Override
  public Page<Transfer> findAll(TransferFilter filter, Pageable pageable) {
    List<Transfer> filtered =
        values().stream()
            .filter(t -> filter.dateFrom() == null || !t.getDate().isBefore(filter.dateFrom()))
            .filter(t -> filter.dateTo() == null || !t.getDate().isAfter(filter.dateTo()))
            .filter(
                t ->
                    filter.accountIds().isEmpty()
                        || filter.accountIds().contains(t.getFromAccountId())
                        || filter.accountIds().contains(t.getToAccountId()))
            .filter(
                t ->
                    filter.investmentProductId() == null
                        || t.getTradeConfirmation()
                            .map(
                                c ->
                                    c.getLines().stream()
                                        .anyMatch(
                                            l ->
                                                filter.investmentProductId().equals(l.productId())))
                            .orElse(false))
            .filter(
                t ->
                    !filter.hasSearchText()
                        || FakeTextSearch.contains(t.getDescription(), filter.searchText())
                        || FakeTextSearch.contains(t.getAdditionalNotes(), filter.searchText()))
            .sorted(NEWEST_FIRST)
            .toList();

    // Pageable.unpaged() means "every match" (F013 export), as for real Spring Data JPA.
    if (pageable.isUnpaged()) {
      return new PageImpl<>(filtered);
    }

    int start = (int) pageable.getOffset();
    int end = Math.min(start + pageable.getPageSize(), filtered.size());
    List<Transfer> pageContent =
        start >= filtered.size() ? List.of() : filtered.subList(start, end);
    return new PageImpl<>(pageContent, pageable, filtered.size());
  }

  @Override
  public List<LocalDate> findDistinctDatesBetween(LocalDate from, LocalDate to) {
    return values().stream()
        .map(Transfer::getDate)
        .filter(date -> !date.isBefore(from) && !date.isAfter(to))
        .distinct()
        .toList();
  }

  @Override
  public boolean existsByAccountId(UUID accountId) {
    return values().stream()
        .anyMatch(
            t -> t.getFromAccountId().equals(accountId) || t.getToAccountId().equals(accountId));
  }

  @Override
  public List<Transfer> findByAccountIdOnOrBefore(UUID accountId, LocalDate asOfDate) {
    return values().stream()
        .filter(
            t ->
                (t.getFromAccountId().equals(accountId) || t.getToAccountId().equals(accountId))
                    && !t.getDate().isAfter(asOfDate))
        .toList();
  }

  @Override
  public List<TransferDescriptionSuggestion> findDescriptionSuggestions(int limit) {
    // Mirrors TransferJpaRepository.findDescriptionSuggestions: change them together.
    Map<String, Transfer> latest = new LinkedHashMap<>();
    values().stream()
        .filter(t -> t.getTradeConfirmation().isEmpty())
        .sorted(NEWEST_FIRST)
        .forEach(t -> latest.putIfAbsent(FakeTextSearch.fold(t.getDescription().strip()), t));
    return latest.values().stream()
        .map(
            t ->
                new TransferDescriptionSuggestion(
                    t.getDescription(), t.getFromAccountId(), t.getToAccountId()))
        .limit(limit)
        .toList();
  }
}
