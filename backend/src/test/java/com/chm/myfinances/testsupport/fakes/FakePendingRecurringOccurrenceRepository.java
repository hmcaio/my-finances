package com.chm.myfinances.testsupport.fakes;

import com.chm.myfinances.domain.recurringtemplate.PendingRecurringOccurrence;
import com.chm.myfinances.domain.recurringtemplate.PendingRecurringOccurrenceRepository;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;

/**
 * In-memory test double for {@link PendingRecurringOccurrenceRepository}, shared across
 * application-service tests (same spirit as {@link FakeBudgetRepository}).
 */
public final class FakePendingRecurringOccurrenceRepository
    extends InMemoryRepository<PendingRecurringOccurrence>
    implements PendingRecurringOccurrenceRepository {

  public FakePendingRecurringOccurrenceRepository() {
    super(PendingRecurringOccurrence::getId);
  }

  @Override
  public List<PendingRecurringOccurrence> findByDueDateBetween(LocalDate from, LocalDate to) {
    return values().stream()
        .filter(o -> !o.getDueDate().isBefore(from) && !o.getDueDate().isAfter(to))
        .sorted(Comparator.comparing(PendingRecurringOccurrence::getDueDate))
        .toList();
  }

  @Override
  public void deleteByTemplateId(UUID templateId) {
    values().removeIf(o -> o.getTemplateId().equals(templateId));
  }

  @Override
  public boolean existsByTemplateIdAndDueDate(UUID templateId, LocalDate dueDate) {
    return values().stream()
        .anyMatch(o -> o.getTemplateId().equals(templateId) && o.getDueDate().equals(dueDate));
  }

  @Override
  public boolean insertIfAbsent(PendingRecurringOccurrence occurrence) {
    if (existsByTemplateIdAndDueDate(occurrence.getTemplateId(), occurrence.getDueDate())) {
      return false;
    }
    save(occurrence);
    return true;
  }

  @Override
  public List<PendingRecurringOccurrence> findByTemplateId(UUID templateId) {
    return values().stream().filter(o -> o.getTemplateId().equals(templateId)).toList();
  }
}
