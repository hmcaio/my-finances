package com.chm.myfinances.application.budget;

import com.chm.myfinances.domain.budget.Budget;
import com.chm.myfinances.domain.budget.BudgetRepository;
import com.chm.myfinances.domain.budget.BudgetVersion;
import com.chm.myfinances.domain.transaction.TransactionRepository;
import java.math.BigDecimal;
import java.time.YearMonth;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;

/**
 * Computes budget-vs-actual for every budgeted category for a given month (F006 spec's {@code GET
 * /api/budgets/report?month=YYYY-MM}, PRD S5.6): {@code cap} is whichever {@link BudgetVersion}
 * {@link BudgetCapQuery} resolves as effective for that month, {@code actual} is the sum of the
 * month's expense transactions in the category across all accounts (PRD S5.6), summed at the
 * persistence layer by {@link TransactionRepository#sumExpenseAmountByCategoryForDateRange}. The
 * caps and the sums are each one read for all budgets (issue #362). Same application-layer "query
 * object for a computed-not-stored value" convention as F003's {@code AccountBalanceQuery} and this
 * feature's own {@code BudgetCapQuery}.
 */
@Service
public class BudgetReportQuery {

  private final BudgetRepository budgetRepository;
  private final BudgetCapQuery budgetCapQuery;
  private final TransactionRepository transactionRepository;

  public BudgetReportQuery(
      BudgetRepository budgetRepository,
      BudgetCapQuery budgetCapQuery,
      TransactionRepository transactionRepository) {
    this.budgetRepository = budgetRepository;
    this.budgetCapQuery = budgetCapQuery;
    this.transactionRepository = transactionRepository;
  }

  public List<BudgetReportLine> forMonth(YearMonth month) {
    List<Budget> budgets = budgetRepository.findAll();
    Map<UUID, BudgetVersion> caps =
        budgetCapQuery.effectiveCaps(budgets.stream().map(Budget::getId).toList(), month);
    Map<UUID, BigDecimal> actuals =
        transactionRepository.sumExpenseAmountByCategoryForDateRange(
            month.atDay(1), month.atEndOfMonth());
    return budgets.stream()
        .map(
            budget ->
                toReportLine(
                    budget,
                    caps.get(budget.getId()),
                    actuals.getOrDefault(budget.getCategoryId(), BigDecimal.ZERO)))
        .flatMap(Optional::stream)
        .toList();
  }

  /** {@link #forMonth} with its totals, which only the lines that have a cap count in. */
  public BudgetReport reportFor(YearMonth month) {
    List<BudgetReportLine> lines = forMonth(month);
    BigDecimal cap = BigDecimal.ZERO.setScale(2);
    BigDecimal actual = BigDecimal.ZERO.setScale(2);
    for (BudgetReportLine line : lines) {
      if (line.cap() != null) {
        cap = cap.add(line.cap());
        actual = actual.add(line.actual());
      }
    }
    return new BudgetReport(lines, new BudgetReportTotals(cap, actual, cap.subtract(actual)));
  }

  /**
   * Empty when the budget is stopped (its {@code effective} version is a tombstone); a {@code null}
   * {@code effective} is a budget with no version yet, which has a line with no cap.
   */
  private static Optional<BudgetReportLine> toReportLine(
      Budget budget, BudgetVersion effective, BigDecimal actual) {
    if (effective != null && effective.isTombstone()) {
      return Optional.empty();
    }
    BigDecimal cap = effective == null ? null : effective.getMonthlyCap();
    return Optional.of(BudgetReportLine.of(budget.getCategoryId(), cap, actual));
  }
}
