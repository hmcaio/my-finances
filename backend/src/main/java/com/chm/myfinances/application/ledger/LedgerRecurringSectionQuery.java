package com.chm.myfinances.application.ledger;

import com.chm.myfinances.application.ledger.LedgerRecurringSection.PendingRow;
import com.chm.myfinances.application.ledger.LedgerRecurringSection.UpcomingRow;
import com.chm.myfinances.application.recurringtemplate.RecurringOccurrenceCatchUpService;
import com.chm.myfinances.application.shared.ListOrder;
import com.chm.myfinances.domain.category.Category;
import com.chm.myfinances.domain.category.CategoryRepository;
import com.chm.myfinances.domain.category.CategoryType;
import com.chm.myfinances.domain.recurringtemplate.PendingRecurringOccurrence;
import com.chm.myfinances.domain.recurringtemplate.PendingRecurringOccurrenceRepository;
import com.chm.myfinances.domain.recurringtemplate.RecurringOccurrenceGenerator;
import com.chm.myfinances.domain.recurringtemplate.RecurringTemplate;
import com.chm.myfinances.domain.recurringtemplate.RecurringTemplateFilter;
import com.chm.myfinances.domain.recurringtemplate.RecurringTemplateRepository;
import com.chm.myfinances.domain.recurringtemplate.RecurringTemplateVersion;
import com.chm.myfinances.domain.recurringtemplate.RecurringTemplateVersionRepository;
import java.math.BigDecimal;
import java.time.YearMonth;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * The pending and upcoming rows of the Ledger's Recurring section (F043), filtered through the
 * templates. Deliberately not transactional: catch-up runs first and commits template by template,
 * so one broken template cannot roll back the others.
 */
@Service
public class LedgerRecurringSectionQuery {

  private static final Logger log = LoggerFactory.getLogger(LedgerRecurringSectionQuery.class);

  private final RecurringOccurrenceCatchUpService catchUpService;
  private final RecurringTemplateRepository templateRepository;
  private final RecurringTemplateVersionRepository versionRepository;
  private final PendingRecurringOccurrenceRepository pendingRepository;
  private final CategoryRepository categoryRepository;

  public LedgerRecurringSectionQuery(
      RecurringOccurrenceCatchUpService catchUpService,
      RecurringTemplateRepository templateRepository,
      RecurringTemplateVersionRepository versionRepository,
      PendingRecurringOccurrenceRepository pendingRepository,
      CategoryRepository categoryRepository) {
    this.catchUpService = catchUpService;
    this.templateRepository = templateRepository;
    this.versionRepository = versionRepository;
    this.pendingRepository = pendingRepository;
    this.categoryRepository = categoryRepository;
  }

  /** {@code filter}'s dates are ignored: the section is {@code month}'s. */
  public LedgerRecurringSection section(YearMonth month, LedgerFilter filter) {
    // Templates are never transfers and have no payment method.
    if (filter.type() == LedgerEntryType.TRANSFER || !filter.paymentMethodIds().isEmpty()) {
      return LedgerRecurringSection.empty();
    }
    catchUpService.runCatchUp();

    Map<UUID, CategoryType> typeByCategoryId =
        categoryRepository.findAll().stream()
            .collect(Collectors.toMap(Category::getId, Category::getType));
    Set<UUID> typeCategoryIds = categoriesOfType(typeByCategoryId, filter.type());
    // An empty set means "no constraint" to the filter, so "none has this type" stops here.
    if (filter.type() != null && typeCategoryIds.isEmpty()) {
      return LedgerRecurringSection.empty();
    }

    Map<UUID, RecurringTemplate> templates =
        templateRepository
            .findMatching(
                new RecurringTemplateFilter(
                    filter.accountIds(),
                    filter.categoryIds(),
                    typeCategoryIds,
                    filter.searchText()))
            .stream()
            .collect(Collectors.toMap(RecurringTemplate::getId, Function.identity()));

    List<PendingRow> pending = pendingRows(month, templates);
    List<UpcomingRow> upcoming = upcomingRows(month, templates);
    log.debug(
        "Recurring section has {} pending and {} upcoming row(s) from {} template(s)",
        pending.size(),
        upcoming.size(),
        templates.size());
    return new LedgerRecurringSection(pending, upcoming, toGo(pending, upcoming, typeByCategoryId));
  }

  private static Set<UUID> categoriesOfType(
      Map<UUID, CategoryType> typeByCategoryId, LedgerEntryType type) {
    if (type == null) {
      return Set.of();
    }
    CategoryType categoryType = CategoryType.valueOf(type.name());
    return typeByCategoryId.entrySet().stream()
        .filter(category -> category.getValue() == categoryType)
        .map(Map.Entry::getKey)
        .collect(Collectors.toSet());
  }

  private List<PendingRow> pendingRows(YearMonth month, Map<UUID, RecurringTemplate> templates) {
    List<PendingRecurringOccurrence> occurrences =
        pendingRepository.findByDueDateBetween(month.atDay(1), month.atEndOfMonth()).stream()
            .filter(occurrence -> templates.containsKey(occurrence.getTemplateId()))
            .toList();
    Map<UUID, RecurringTemplateVersion> versions =
        versionRepository
            .findAllByIds(
                occurrences.stream()
                    .map(PendingRecurringOccurrence::getTemplateVersionId)
                    .collect(Collectors.toSet()))
            .stream()
            .collect(Collectors.toMap(RecurringTemplateVersion::getId, Function.identity()));
    return occurrences.stream()
        .map(
            occurrence -> {
              RecurringTemplate template = templates.get(occurrence.getTemplateId());
              return new PendingRow(
                  occurrence.getId(),
                  template.getId(),
                  occurrence.getDueDate(),
                  versions.get(occurrence.getTemplateVersionId()).getAmount(),
                  template.getDescription(),
                  template.getCategoryId(),
                  template.getAccountId());
            })
        .sorted(
            Comparator.comparing(PendingRow::dueDate)
                .thenComparing(PendingRow::description, ListOrder.byName())
                .thenComparing(row -> row.templateId().toString()))
        .toList();
  }

  private List<UpcomingRow> upcomingRows(YearMonth month, Map<UUID, RecurringTemplate> templates) {
    Map<UUID, List<RecurringTemplateVersion>> versions =
        versionRepository.findByTemplateIds(templates.keySet()).stream()
            .collect(Collectors.groupingBy(RecurringTemplateVersion::getTemplateId));
    return templates.values().stream()
        .flatMap(
            template ->
                RecurringOccurrenceGenerator.upcomingFor(
                    template.isActive(),
                    versions.getOrDefault(template.getId(), List.of()),
                    template.getLastGeneratedFor(),
                    month)
                    .map(
                        cycle ->
                            new UpcomingRow(
                                template.getId(),
                                cycle.dueDate(),
                                cycle.version().getAmount(),
                                template.getDescription(),
                                template.getCategoryId(),
                                template.getAccountId()))
                    .stream())
        .sorted(
            Comparator.comparing(UpcomingRow::dueDate)
                .thenComparing(UpcomingRow::description, ListOrder.byName())
                .thenComparing(row -> row.templateId().toString()))
        .toList();
  }

  /** A template's type is its category's. */
  private static BigDecimal toGo(
      List<PendingRow> pending,
      List<UpcomingRow> upcoming,
      Map<UUID, CategoryType> typeByCategoryId) {
    BigDecimal net = BigDecimal.ZERO.setScale(2);
    for (PendingRow row : pending) {
      net = net.add(signed(row.amount(), typeByCategoryId.get(row.categoryId())));
    }
    for (UpcomingRow row : upcoming) {
      net = net.add(signed(row.amount(), typeByCategoryId.get(row.categoryId())));
    }
    return net;
  }

  private static BigDecimal signed(BigDecimal amount, CategoryType type) {
    return type == CategoryType.INCOME ? amount : amount.negate();
  }
}
