package com.chm.myfinances.testsupport.fakes;

import com.chm.myfinances.domain.recurringtemplate.RecurringTemplate;
import com.chm.myfinances.domain.recurringtemplate.RecurringTemplateFilter;
import com.chm.myfinances.domain.recurringtemplate.RecurringTemplateRepository;
import java.util.Comparator;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * In-memory test double for {@link RecurringTemplateRepository}, shared across application-service
 * tests (same spirit as {@link FakeBudgetRepository}).
 */
public final class FakeRecurringTemplateRepository extends InMemoryRepository<RecurringTemplate>
    implements RecurringTemplateRepository {

  public FakeRecurringTemplateRepository() {
    super(RecurringTemplate::getId);
  }

  @Override
  public List<RecurringTemplate> findMatching(RecurringTemplateFilter filter) {
    return values().stream()
        .filter(t -> matches(filter.accountIds(), t.getAccountId()))
        .filter(t -> matches(filter.categoryIds(), t.getCategoryId()))
        .filter(t -> matches(filter.typeCategoryIds(), t.getCategoryId()))
        .filter(
            t ->
                filter.searchText() == null
                    || FakeTextSearch.contains(t.getDescription(), filter.searchText()))
        .sorted(Comparator.comparing(t -> t.getId().toString()))
        .toList();
  }

  private static boolean matches(Set<UUID> ids, UUID id) {
    return ids.isEmpty() || ids.contains(id);
  }

  @Override
  public List<RecurringTemplate> findAllActive() {
    return values().stream().filter(RecurringTemplate::isActive).toList();
  }

  @Override
  public List<RecurringTemplate> findByAccountId(UUID accountId) {
    return values().stream().filter(t -> t.getAccountId().equals(accountId)).toList();
  }

  @Override
  public boolean existsByAccountId(UUID accountId) {
    return values().stream().anyMatch(t -> t.getAccountId().equals(accountId));
  }

  @Override
  public boolean existsByCategoryId(UUID categoryId) {
    return values().stream().anyMatch(t -> t.getCategoryId().equals(categoryId));
  }
}
