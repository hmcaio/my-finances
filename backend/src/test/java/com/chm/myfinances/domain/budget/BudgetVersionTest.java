package com.chm.myfinances.domain.budget;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.time.YearMonth;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/**
 * Domain-level unit tests for {@link BudgetVersion} (PRD S5.6, F006 spec), written before {@link
 * BudgetVersion} itself (ADR 0004). Covers plan.md's three domain rules: a version's own field
 * invariants, the same-month "replace, don't duplicate" cap edit, and - the bulk of this file -
 * {@link BudgetVersion#resolveEffective}'s version-resolution rule ("the version with the latest
 * {@code effectiveFrom} that is {@code <=} the month in question", F006 spec).
 */
class BudgetVersionTest {

  private static final UUID BUDGET_ID = UUID.randomUUID();

  @Test
  void createsWithGivenFields() {
    UUID id = UUID.randomUUID();
    YearMonth effectiveFrom = YearMonth.of(2026, 3);

    BudgetVersion version =
        BudgetVersion.create(id, BUDGET_ID, new BigDecimal("500.00"), effectiveFrom);

    assertThat(version.getId()).isEqualTo(id);
    assertThat(version.getBudgetId()).isEqualTo(BUDGET_ID);
    assertThat(version.getMonthlyCap()).isEqualByComparingTo("500.00");
    assertThat(version.getEffectiveFrom()).isEqualTo(effectiveFrom);
  }

  @Test
  void createRejectsNullId() {
    assertThatThrownBy(() -> BudgetVersion.create(null, BUDGET_ID, BigDecimal.TEN, YearMonth.now()))
        .isInstanceOf(NullPointerException.class)
        .hasMessage("id must not be null");
  }

  @Test
  void createRejectsNullBudgetId() {
    assertThatThrownBy(
            () -> BudgetVersion.create(UUID.randomUUID(), null, BigDecimal.TEN, YearMonth.now()))
        .isInstanceOf(NullPointerException.class)
        .hasMessage("budgetId must not be null");
  }

  @Test
  void createRejectsNullEffectiveFrom() {
    assertThatThrownBy(
            () -> BudgetVersion.create(UUID.randomUUID(), BUDGET_ID, BigDecimal.TEN, null))
        .isInstanceOf(NullPointerException.class)
        .hasMessage("effectiveFrom must not be null");
  }

  @Test
  void createRejectsNullMonthlyCap() {
    assertThatThrownBy(
            () -> BudgetVersion.create(UUID.randomUUID(), BUDGET_ID, null, YearMonth.now()))
        .isInstanceOf(NullPointerException.class)
        .hasMessage("monthlyCap must not be null");
  }

  @Test
  void createRejectsZeroMonthlyCap() {
    assertThatThrownBy(
            () ->
                BudgetVersion.create(
                    UUID.randomUUID(), BUDGET_ID, BigDecimal.ZERO, YearMonth.now()))
        .isInstanceOf(IllegalArgumentException.class)
        .hasMessage("monthlyCap must be positive");
  }

  @Test
  void createRejectsNegativeMonthlyCap() {
    assertThatThrownBy(
            () ->
                BudgetVersion.create(
                    UUID.randomUUID(), BUDGET_ID, new BigDecimal("-1.00"), YearMonth.now()))
        .isInstanceOf(IllegalArgumentException.class)
        .hasMessage("monthlyCap must be positive");
  }

  @Test
  void tombstoneHasNoCapAndIsFlaggedAsStopped() {
    UUID id = UUID.randomUUID();

    BudgetVersion tombstone = BudgetVersion.tombstone(id, BUDGET_ID, YearMonth.of(2026, 5));

    assertThat(tombstone.getId()).isEqualTo(id);
    assertThat(tombstone.getBudgetId()).isEqualTo(BUDGET_ID);
    assertThat(tombstone.getMonthlyCap()).isNull();
    assertThat(tombstone.isTombstone()).isTrue();
    assertThat(tombstone.getEffectiveFrom()).isEqualTo(YearMonth.of(2026, 5));
  }

  @Test
  void aVersionWithACapIsNotATombstone() {
    assertThat(version(YearMonth.of(2026, 1), "100.00").isTombstone()).isFalse();
  }

  @Test
  void reconstituteAcceptsANullCapAsATombstone() {
    BudgetVersion tombstone =
        BudgetVersion.reconstitute(UUID.randomUUID(), BUDGET_ID, null, YearMonth.of(2026, 5));

    assertThat(tombstone.isTombstone()).isTrue();
  }

  @Test
  void createStillRejectsANullCap() {
    // Only the tombstone factory / reconstitute may produce a null cap.
    assertThatThrownBy(
            () -> BudgetVersion.create(UUID.randomUUID(), BUDGET_ID, null, YearMonth.now()))
        .isInstanceOf(NullPointerException.class)
        .hasMessage("monthlyCap must not be null");
  }

  @Test
  void stopTurnsAnExistingVersionIntoATombstoneInPlace() {
    BudgetVersion version = version(YearMonth.of(2026, 3), "500.00");

    version.stop();

    assertThat(version.isTombstone()).isTrue();
    assertThat(version.getMonthlyCap()).isNull();
    assertThat(version.getEffectiveFrom()).isEqualTo(YearMonth.of(2026, 3));
  }

  @Test
  void updateCapOnATombstoneResumesTheBudget() {
    BudgetVersion tombstone =
        BudgetVersion.tombstone(UUID.randomUUID(), BUDGET_ID, YearMonth.now());

    tombstone.updateCap(new BigDecimal("250.00"));

    assertThat(tombstone.isTombstone()).isFalse();
    assertThat(tombstone.getMonthlyCap()).isEqualByComparingTo("250.00");
  }

  @Test
  void updateCapStillRejectsNull() {
    BudgetVersion version = version(YearMonth.now(), "10.00");

    assertThatThrownBy(() -> version.updateCap(null))
        .isInstanceOf(NullPointerException.class)
        .hasMessage("monthlyCap must not be null");
  }

  @Test
  void resolveEffectiveReturnsTheTombstoneFromItsMonthOnAndTheCapBefore() {
    BudgetVersion january = version(YearMonth.of(2026, 1), "100.00");
    BudgetVersion tombstone =
        BudgetVersion.tombstone(UUID.randomUUID(), BUDGET_ID, YearMonth.of(2026, 4));
    List<BudgetVersion> versions = List.of(january, tombstone);

    assertThat(BudgetVersion.resolveEffective(versions, YearMonth.of(2026, 3))).contains(january);
    assertThat(BudgetVersion.resolveEffective(versions, YearMonth.of(2026, 4))).contains(tombstone);
    assertThat(BudgetVersion.resolveEffective(versions, YearMonth.of(2026, 9))).contains(tombstone);
  }

  @Test
  void resolveEffectiveAfterStopThenResumeLeavesTheGapAsATombstone() {
    BudgetVersion january = version(YearMonth.of(2026, 1), "100.00");
    BudgetVersion tombstone =
        BudgetVersion.tombstone(UUID.randomUUID(), BUDGET_ID, YearMonth.of(2026, 4));
    BudgetVersion resumed = version(YearMonth.of(2026, 8), "150.00");
    List<BudgetVersion> versions = List.of(january, tombstone, resumed);

    assertThat(BudgetVersion.resolveEffective(versions, YearMonth.of(2026, 6))).contains(tombstone);
    assertThat(BudgetVersion.resolveEffective(versions, YearMonth.of(2026, 8))).contains(resumed);
  }

  @Test
  void updateCapReplacesTheCapInPlace() {
    BudgetVersion version =
        BudgetVersion.create(
            UUID.randomUUID(), BUDGET_ID, new BigDecimal("500.00"), YearMonth.of(2026, 3));

    version.updateCap(new BigDecimal("600.00"));

    assertThat(version.getMonthlyCap()).isEqualByComparingTo("600.00");
    // effectiveFrom/budgetId/id are untouched - only the cap itself is corrected in place.
    assertThat(version.getEffectiveFrom()).isEqualTo(YearMonth.of(2026, 3));
  }

  @Test
  void updateCapRejectsNonPositiveValue() {
    BudgetVersion version =
        BudgetVersion.create(UUID.randomUUID(), BUDGET_ID, BigDecimal.TEN, YearMonth.now());

    assertThatThrownBy(() -> version.updateCap(BigDecimal.ZERO))
        .isInstanceOf(IllegalArgumentException.class)
        .hasMessage("monthlyCap must be positive");
  }

  @Test
  void resolveEffectivePicksTheLatestVersionAtOrBeforeTheTargetMonth() {
    BudgetVersion january = version(YearMonth.of(2026, 1), "100.00");
    BudgetVersion march = version(YearMonth.of(2026, 3), "200.00");
    BudgetVersion june = version(YearMonth.of(2026, 6), "300.00");

    Optional<BudgetVersion> resolved =
        BudgetVersion.resolveEffective(List.of(january, march, june), YearMonth.of(2026, 5));

    assertThat(resolved).contains(march);
  }

  @Test
  void resolveEffectiveMatchesExactlyOnTheEffectiveMonthItself() {
    BudgetVersion march = version(YearMonth.of(2026, 3), "200.00");

    Optional<BudgetVersion> resolved =
        BudgetVersion.resolveEffective(List.of(march), YearMonth.of(2026, 3));

    assertThat(resolved).contains(march);
  }

  @Test
  void resolveEffectiveIgnoresVersionsAfterTheTargetMonth() {
    BudgetVersion future = version(YearMonth.of(2026, 12), "999.00");

    Optional<BudgetVersion> resolved =
        BudgetVersion.resolveEffective(List.of(future), YearMonth.of(2026, 1));

    assertThat(resolved).isEmpty();
  }

  @Test
  void resolveEffectiveReturnsEmptyWhenNoVersionsGiven() {
    assertThat(BudgetVersion.resolveEffective(List.of(), YearMonth.of(2026, 1))).isEmpty();
  }

  @Test
  void resolveEffectiveIsUnaffectedByListOrder() {
    BudgetVersion january = version(YearMonth.of(2026, 1), "100.00");
    BudgetVersion march = version(YearMonth.of(2026, 3), "200.00");

    Optional<BudgetVersion> resolved =
        BudgetVersion.resolveEffective(List.of(march, january), YearMonth.of(2026, 5));

    assertThat(resolved).contains(march);
  }

  private static BudgetVersion version(YearMonth effectiveFrom, String cap) {
    return BudgetVersion.create(UUID.randomUUID(), BUDGET_ID, new BigDecimal(cap), effectiveFrom);
  }
}
