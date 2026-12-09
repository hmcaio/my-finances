package com.chm.myfinances.domain.investmentsnapshot;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/**
 * Domain-level unit tests for {@link InvestmentSnapshot}, rekeyed by holding (F022/ADR 0020). Pure
 * JUnit, written before the class itself (ADR 0004).
 */
class InvestmentSnapshotTest {

  private static final UUID HOLDING_ID = UUID.randomUUID();
  private static final LocalDate DATE = LocalDate.of(2026, 3, 31);

  @Test
  void createsWithGivenFields() {
    UUID id = UUID.randomUUID();

    InvestmentSnapshot snapshot =
        InvestmentSnapshot.create(id, HOLDING_ID, DATE, new BigDecimal("1234.56"));

    assertThat(snapshot.getId()).isEqualTo(id);
    assertThat(snapshot.getHoldingId()).isEqualTo(HOLDING_ID);
    assertThat(snapshot.getDate()).isEqualTo(DATE);
    assertThat(snapshot.getBalance()).isEqualByComparingTo("1234.56");
  }

  @Test
  void createAllowsAZeroBalanceForALiquidatedPosition() {
    InvestmentSnapshot snapshot =
        InvestmentSnapshot.create(UUID.randomUUID(), HOLDING_ID, DATE, BigDecimal.ZERO);

    assertThat(snapshot.getBalance()).isEqualByComparingTo("0");
  }

  @Test
  void createRejectsANegativeBalance() {
    assertThatThrownBy(
            () ->
                InvestmentSnapshot.create(
                    UUID.randomUUID(), HOLDING_ID, DATE, new BigDecimal("-0.01")))
        .isInstanceOf(IllegalArgumentException.class)
        .hasMessage("balance must not be negative");
  }

  @Test
  void createRejectsNullFields() {
    assertThatThrownBy(() -> InvestmentSnapshot.create(null, HOLDING_ID, DATE, BigDecimal.ONE))
        .isInstanceOf(NullPointerException.class)
        .hasMessage("id must not be null");
    assertThatThrownBy(
            () -> InvestmentSnapshot.create(UUID.randomUUID(), null, DATE, BigDecimal.ONE))
        .isInstanceOf(NullPointerException.class)
        .hasMessage("holdingId must not be null");
    assertThatThrownBy(
            () -> InvestmentSnapshot.create(UUID.randomUUID(), HOLDING_ID, null, BigDecimal.ONE))
        .isInstanceOf(NullPointerException.class)
        .hasMessage("date must not be null");
    assertThatThrownBy(() -> InvestmentSnapshot.create(UUID.randomUUID(), HOLDING_ID, DATE, null))
        .isInstanceOf(NullPointerException.class)
        .hasMessage("balance must not be null");
  }

  @Test
  void replaceBalanceUpdatesTheBalance() {
    InvestmentSnapshot snapshot =
        InvestmentSnapshot.create(UUID.randomUUID(), HOLDING_ID, DATE, BigDecimal.TEN);

    snapshot.replaceBalance(new BigDecimal("99.99"));

    assertThat(snapshot.getBalance()).isEqualByComparingTo("99.99");
  }

  @Test
  void replaceBalanceAllowsZero() {
    InvestmentSnapshot snapshot =
        InvestmentSnapshot.create(UUID.randomUUID(), HOLDING_ID, DATE, BigDecimal.TEN);

    snapshot.replaceBalance(BigDecimal.ZERO);

    assertThat(snapshot.getBalance()).isEqualByComparingTo("0");
  }

  @Test
  void replaceBalanceRejectsANegativeBalanceAndKeepsTheOldOne() {
    InvestmentSnapshot snapshot =
        InvestmentSnapshot.create(UUID.randomUUID(), HOLDING_ID, DATE, BigDecimal.TEN);

    assertThatThrownBy(() -> snapshot.replaceBalance(new BigDecimal("-1")))
        .isInstanceOf(IllegalArgumentException.class)
        .hasMessage("balance must not be negative");
    assertThat(snapshot.getBalance()).isEqualByComparingTo("10");
  }

  @Test
  void moveToChangesTheDate() {
    InvestmentSnapshot snapshot =
        InvestmentSnapshot.create(UUID.randomUUID(), HOLDING_ID, DATE, BigDecimal.TEN);

    snapshot.moveTo(DATE.minusDays(3));

    assertThat(snapshot.getDate()).isEqualTo(DATE.minusDays(3));
  }

  @Test
  void moveToRejectsANullDateAndKeepsTheOldOne() {
    InvestmentSnapshot snapshot =
        InvestmentSnapshot.create(UUID.randomUUID(), HOLDING_ID, DATE, BigDecimal.TEN);

    assertThatThrownBy(() -> snapshot.moveTo(null))
        .isInstanceOf(NullPointerException.class)
        .hasMessage("date must not be null");
    assertThat(snapshot.getDate()).isEqualTo(DATE);
  }

  @Test
  void reconstituteRebuildsFromPersistedState() {
    UUID id = UUID.randomUUID();

    InvestmentSnapshot snapshot =
        InvestmentSnapshot.reconstitute(id, HOLDING_ID, DATE, new BigDecimal("5.00"));

    assertThat(snapshot.getId()).isEqualTo(id);
    assertThat(snapshot.getHoldingId()).isEqualTo(HOLDING_ID);
    assertThat(snapshot.getDate()).isEqualTo(DATE);
    assertThat(snapshot.getBalance()).isEqualByComparingTo("5.00");
  }
}
