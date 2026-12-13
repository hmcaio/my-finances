package com.chm.myfinances.application.goal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.chm.myfinances.application.goal.GoalAllocationCapacityQuery.AllocationCapacity;
import com.chm.myfinances.domain.goal.Goal;
import com.chm.myfinances.domain.goal.GoalAllocation;
import com.chm.myfinances.domain.goal.GoalStatus;
import com.chm.myfinances.testsupport.fakes.FakeGoalAllocationRepository;
import com.chm.myfinances.testsupport.fakes.FakeGoalRepository;
import com.chm.myfinances.testsupport.fakes.FakeInvestmentProductRepository;
import com.chm.myfinances.testsupport.mothers.GoalMother;
import com.chm.myfinances.testsupport.mothers.InvestmentProductMother;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/**
 * Application-layer tests for {@link GoalAllocationCapacityQuery} (F049): the share of each product
 * still free for a goal, after what the other non-archived goals hold.
 */
class GoalAllocationCapacityQueryTest {

  private final FakeGoalRepository goalRepository = new FakeGoalRepository();
  private final FakeGoalAllocationRepository allocationRepository =
      new FakeGoalAllocationRepository(goalRepository);
  private final FakeInvestmentProductRepository productRepository =
      new FakeInvestmentProductRepository();
  private final GoalAllocationCapacityQuery query =
      new GoalAllocationCapacityQuery(goalRepository, allocationRepository, productRepository);

  private final Goal car = goal("Car", GoalStatus.ACTIVE);

  private Goal goal(String name, GoalStatus status) {
    return goalRepository.save(GoalMother.goal().withName(name).withStatus(status).build());
  }

  private UUID product(String name) {
    return productRepository.save(InvestmentProductMother.product().withName(name).build()).getId();
  }

  private void allocate(Goal goal, UUID productId, String percentage) {
    allocationRepository.replaceForGoal(
        goal.getId(),
        List.of(
            GoalAllocation.create(
                UUID.randomUUID(), goal.getId(), productId, new BigDecimal(percentage))));
  }

  @Test
  void aProductNoOtherGoalAllocatesIsFullyAvailable() {
    UUID fund = product("Fund");

    assertThat(query.capacityFor(car.getId()))
        .containsExactly(new AllocationCapacity(fund, new BigDecimal("100.00")));
  }

  @Test
  void anotherGoalsShareIsSubtractedWithTwoDecimals() {
    UUID fund = product("Fund");
    allocate(goal("Trip", GoalStatus.ACTIVE), fund, "60");

    assertThat(query.capacityFor(car.getId()))
        .containsExactly(new AllocationCapacity(fund, new BigDecimal("40.00")));
  }

  @Test
  void anArchivedGoalsShareIsIgnored() {
    UUID fund = product("Fund");
    allocate(goal("Old", GoalStatus.ARCHIVED), fund, "60");

    assertThat(query.capacityFor(car.getId()))
        .containsExactly(new AllocationCapacity(fund, new BigDecimal("100.00")));
  }

  @Test
  void thisGoalsOwnShareIsIgnored() {
    UUID fund = product("Fund");
    allocate(car, fund, "60");

    assertThat(query.capacityFor(car.getId()))
        .containsExactly(new AllocationCapacity(fund, new BigDecimal("100.00")));
  }

  @Test
  void anOverAllocatedProductFloorsAtZero() {
    UUID fund = product("Fund");
    allocate(goal("Trip", GoalStatus.ACTIVE), fund, "70");
    allocate(goal("House", GoalStatus.ACHIEVED), fund, "50");

    assertThat(query.capacityFor(car.getId()))
        .containsExactly(new AllocationCapacity(fund, new BigDecimal("0.00")));
  }

  @Test
  void anArchivedGoalGetsTheSameAnswer() {
    UUID fund = product("Fund");
    Goal old = goal("Old", GoalStatus.ARCHIVED);
    allocate(car, fund, "30");

    assertThat(query.capacityFor(old.getId()))
        .containsExactly(new AllocationCapacity(fund, new BigDecimal("70.00")));
  }

  @Test
  void productsAreOrderedByNameWithAccentedInitialsInPlace() {
    UUID zeta = product("Zeta");
    UUID bond = product("Bond");
    UUID agio = product("Ágio");

    assertThat(query.capacityFor(car.getId()))
        .extracting(AllocationCapacity::productId)
        .containsExactly(agio, bond, zeta);
  }

  @Test
  void anUnknownGoalIsNotFound() {
    assertThatThrownBy(() -> query.capacityFor(UUID.randomUUID()))
        .isInstanceOf(GoalNotFoundException.class);
  }
}
