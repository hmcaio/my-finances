package com.chm.myfinances.application.ledger;

import com.chm.myfinances.domain.shared.IdSets;
import java.time.LocalDate;
import java.util.Set;
import java.util.UUID;

/**
 * Filter for {@link LedgerQuery#find} (F037). A {@code null} component or an empty id set means "no
 * constraint on this dimension"; a non-empty set matches any of its ids. {@code searchText} is raw
 * user text (the adapters escape it); it is trimmed here and a blank value becomes {@code null},
 * i.e. "no search".
 */
public record LedgerFilter(
    LocalDate dateFrom,
    LocalDate dateTo,
    LedgerEntryType type,
    Set<UUID> accountIds,
    Set<UUID> categoryIds,
    Set<UUID> paymentMethodIds,
    String searchText) {

  public LedgerFilter {
    accountIds = IdSets.copyOf(accountIds);
    categoryIds = IdSets.copyOf(categoryIds);
    paymentMethodIds = IdSets.copyOf(paymentMethodIds);
    if (searchText != null) {
      String trimmed = searchText.trim();
      searchText = trimmed.isEmpty() ? null : trimmed;
    }
  }

  /** No filtering at all. */
  public static LedgerFilter none() {
    return new LedgerFilter(null, null, null, null, null, null, null);
  }
}
