package com.chm.myfinances.domain.transaction;

import com.chm.myfinances.domain.category.CategoryType;
import com.chm.myfinances.domain.shared.IdSets;
import java.time.LocalDate;
import java.util.Set;
import java.util.UUID;

/**
 * Optional filter dimensions for {@link TransactionRepository#findAll} (F004 spec's {@code GET
 * /api/transactions?dateFrom=&dateTo=&categoryId=&accountId=&paymentMethodId=}). A {@code null}
 * field or an empty id set means "no constraint on this dimension"; a non-empty set matches any of
 * its ids. Any combination, including none set at all, is valid.
 *
 * <p>F037 adds two dimensions for the Ledger: {@code type} restricts to income or expense
 * transactions, and {@code searchText} is raw user text matched against {@code description} or
 * {@code additionalNotes}, ignoring case and accents (ADR 0030); the persistence adapter escapes
 * it, so the text here is never a pattern. A blank {@code searchText} means no search.
 */
public record TransactionFilter(
    LocalDate dateFrom,
    LocalDate dateTo,
    Set<UUID> categoryIds,
    Set<UUID> accountIds,
    Set<UUID> paymentMethodIds,
    CategoryType type,
    String searchText) {

  public TransactionFilter {
    categoryIds = IdSets.copyOf(categoryIds);
    accountIds = IdSets.copyOf(accountIds);
    paymentMethodIds = IdSets.copyOf(paymentMethodIds);
  }

  /** At most one id per dimension, and no type or text search. */
  public TransactionFilter(
      LocalDate dateFrom, LocalDate dateTo, UUID categoryId, UUID accountId, UUID paymentMethodId) {
    this(
        dateFrom,
        dateTo,
        IdSets.ofNullable(categoryId),
        IdSets.ofNullable(accountId),
        IdSets.ofNullable(paymentMethodId),
        null,
        null);
  }

  /** No filtering at all - every transaction matches. */
  public static TransactionFilter none() {
    return new TransactionFilter(null, null, null, null, null);
  }

  /** Whether {@link #searchText} narrows the result (non-null and not blank). */
  public boolean hasSearchText() {
    return searchText != null && !searchText.isBlank();
  }
}
