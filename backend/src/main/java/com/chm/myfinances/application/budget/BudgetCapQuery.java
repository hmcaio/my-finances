package com.chm.myfinances.application.budget;

import com.chm.myfinances.domain.budget.BudgetVersion;
import com.chm.myfinances.domain.budget.BudgetVersionRepository;
import java.time.YearMonth;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;

/**
 * Resolves a {@code Budget}'s currently-effective cap for a given month (F006 spec: "GET
 * /api/budgets - list, each with its current cap", and the budget-vs-actual report) by loading
 * every {@link BudgetVersion} of the budgets and delegating to {@link
 * BudgetVersion#resolveEffective} - a computed-not-stored value shared by both {@code
 * BudgetController}'s list endpoint and {@link BudgetReportQuery}. Same application-layer "query
 * object for a computed-not-stored value" convention as F003's {@code AccountBalanceQuery}.
 */
@Service
public class BudgetCapQuery {

  private final BudgetVersionRepository budgetVersionRepository;

  public BudgetCapQuery(BudgetVersionRepository budgetVersionRepository) {
    this.budgetVersionRepository = budgetVersionRepository;
  }

  public Optional<BudgetVersion> effectiveCap(UUID budgetId, YearMonth month) {
    return BudgetVersion.resolveEffective(budgetVersionRepository.findByBudgetId(budgetId), month);
  }

  /**
   * {@link #effectiveCap} of several budgets from one read, keyed by budget id. A budget with no
   * version effective by {@code month} is absent.
   */
  public Map<UUID, BudgetVersion> effectiveCaps(Collection<UUID> budgetIds, YearMonth month) {
    Map<UUID, List<BudgetVersion>> versions =
        budgetVersionRepository.findByBudgetIds(budgetIds).stream()
            .collect(Collectors.groupingBy(BudgetVersion::getBudgetId));
    Map<UUID, BudgetVersion> effective = new HashMap<>();
    versions.forEach(
        (budgetId, ofBudget) ->
            BudgetVersion.resolveEffective(ofBudget, month)
                .ifPresent(version -> effective.put(budgetId, version)));
    return effective;
  }
}
