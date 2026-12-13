package com.chm.myfinances.application.goal;

import com.chm.myfinances.application.shared.ListOrder;
import com.chm.myfinances.domain.goal.GoalAllocationRepository;
import com.chm.myfinances.domain.goal.GoalRepository;
import com.chm.myfinances.domain.investmentproduct.InvestmentProduct;
import com.chm.myfinances.domain.investmentproduct.InvestmentProductRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;

/**
 * The share of each product still free for one goal (F049, ADR 0038): 100% minus what the other
 * non-archived goals hold of it, never below zero. The allocation editor shows it beside each row;
 * {@link GoalService} stays the one that refuses an over-allocation.
 */
@Service
public class GoalAllocationCapacityQuery {

  public record AllocationCapacity(UUID productId, BigDecimal availablePercent) {}

  private static final BigDecimal HUNDRED = new BigDecimal("100");

  private final GoalRepository goalRepository;
  private final GoalAllocationRepository allocationRepository;
  private final InvestmentProductRepository productRepository;

  public GoalAllocationCapacityQuery(
      GoalRepository goalRepository,
      GoalAllocationRepository allocationRepository,
      InvestmentProductRepository productRepository) {
    this.goalRepository = goalRepository;
    this.allocationRepository = allocationRepository;
    this.productRepository = productRepository;
  }

  /** Every product, by name. 404 {@link GoalNotFoundException} for an unknown goal. */
  public List<AllocationCapacity> capacityFor(UUID goalId) {
    if (goalRepository.findById(goalId).isEmpty()) {
      throw new GoalNotFoundException(goalId);
    }
    List<UUID> productIds =
        productRepository.findAll().stream()
            .sorted(
                Comparator.comparing(InvestmentProduct::getName, ListOrder.byName())
                    .thenComparing(InvestmentProduct::getId))
            .map(InvestmentProduct::getId)
            .toList();
    Map<UUID, BigDecimal> taken =
        allocationRepository.sumPercentageByProductExcludingGoal(productIds, goalId);
    return productIds.stream()
        .map(
            id ->
                new AllocationCapacity(
                    id,
                    HUNDRED
                        .subtract(taken.getOrDefault(id, BigDecimal.ZERO))
                        .max(BigDecimal.ZERO)
                        .setScale(2, RoundingMode.HALF_UP)))
        .toList();
  }
}
