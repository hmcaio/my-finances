package com.chm.myfinances.domain.recurringtemplate;

import com.chm.myfinances.domain.shared.IdSets;
import java.util.Set;
import java.util.UUID;

/**
 * Optional filter dimensions for {@link RecurringTemplateRepository#findMatching} (F043: the
 * Ledger's filters applied to templates). An empty id set or a {@code null} {@code searchText}
 * means no constraint; {@code categoryIds} are the categories picked and {@code typeCategoryIds}
 * those of the type picked, and a template's category must be in each non-empty one. {@code
 * searchText} is raw user text matched against {@code description}, ignoring case and accents (ADR
 * 0030).
 */
public record RecurringTemplateFilter(
    Set<UUID> accountIds, Set<UUID> categoryIds, Set<UUID> typeCategoryIds, String searchText) {

  public RecurringTemplateFilter {
    accountIds = IdSets.copyOf(accountIds);
    categoryIds = IdSets.copyOf(categoryIds);
    typeCategoryIds = IdSets.copyOf(typeCategoryIds);
  }
}
