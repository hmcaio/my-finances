package com.chm.myfinances.infrastructure.web.goal;

import com.chm.myfinances.application.goal.GoalAllocationCapacityQuery.AllocationCapacity;
import java.math.BigDecimal;
import java.util.UUID;

/** One product of {@code GET /api/goals/{id}/allocation-capacity} (F049). */
public record GoalAllocationCapacityResponse(UUID productId, BigDecimal availablePercent) {

  public static GoalAllocationCapacityResponse from(AllocationCapacity capacity) {
    return new GoalAllocationCapacityResponse(capacity.productId(), capacity.availablePercent());
  }
}
