package com.chm.myfinances.application.transaction;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.chm.myfinances.application.auditlog.AuditRecorder;
import com.chm.myfinances.application.auditlog.AuditReferenceLabels;
import com.chm.myfinances.application.vehicle.VehicleNotFoundException;
import com.chm.myfinances.application.vehicle.VehicleService;
import com.chm.myfinances.domain.transaction.FuelDetails;
import com.chm.myfinances.domain.transaction.FuelType;
import com.chm.myfinances.domain.vehicle.Vehicle;
import com.chm.myfinances.testsupport.TestClocks;
import com.chm.myfinances.testsupport.fakes.FakeAccountRepository;
import com.chm.myfinances.testsupport.fakes.FakeAuditLog;
import com.chm.myfinances.testsupport.fakes.FakeCategoryRepository;
import com.chm.myfinances.testsupport.fakes.FakeIdGenerator;
import com.chm.myfinances.testsupport.fakes.FakeInvestmentHoldingRepository;
import com.chm.myfinances.testsupport.fakes.FakePaymentMethodRepository;
import com.chm.myfinances.testsupport.fakes.FakeTransactionRepository;
import com.chm.myfinances.testsupport.fakes.FakeVehicleRepository;
import com.chm.myfinances.testsupport.mothers.TransactionMother;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** Tests for {@link FuelStatsQuery} (F046). */
class FuelStatsQueryTest {

  private static final LocalDate TODAY = LocalDate.of(2026, 6, 15);

  private final FakeTransactionRepository transactionRepository = new FakeTransactionRepository();
  private final FakeVehicleRepository vehicleRepository = new FakeVehicleRepository();
  private final AuditRecorder auditRecorder =
      new AuditRecorder(new FakeAuditLog(), AuditReferenceLabels.none());
  private final FuelStatsQuery query =
      new FuelStatsQuery(
          new VehicleService(
              vehicleRepository, transactionRepository, new FakeIdGenerator(), auditRecorder),
          new TransactionService(
              transactionRepository,
              new FakeCategoryRepository(),
              new FakeAccountRepository(),
              new FakePaymentMethodRepository(),
              vehicleRepository,
              new FakeInvestmentHoldingRepository(),
              new FakeIdGenerator(),
              auditRecorder),
          TestClocks.fixedAtStartOf(TODAY));

  private final UUID vehicleId =
      vehicleRepository.save(Vehicle.create(UUID.randomUUID(), "Demo Car")).getId();

  private void fill(LocalDate date, String amount, String liters, String price, String km) {
    transactionRepository.save(
        TransactionMother.expense()
            .withDate(date)
            .withAmount(new BigDecimal(amount))
            .withFuelDetails(
                new FuelDetails(
                    vehicleId,
                    FuelType.GASOLINA,
                    new BigDecimal(liters),
                    new BigDecimal(price),
                    km == null ? null : new BigDecimal(km),
                    null))
            .build());
  }

  private FuelStats stats() {
    return query.statsFor(vehicleId);
  }

  @Test
  void kmPerLiterIsTotalKmOverTotalLitersAcrossTheLastThreeFillsWithARatio() {
    fill(TODAY.minusDays(50), "50.00", "10", "5", "999");
    fill(TODAY.minusDays(40), "200.00", "40", "5", "400");
    fill(TODAY.minusDays(30), "50.00", "10", "5", "150");
    fill(TODAY.minusDays(20), "100.00", "20", "5", null);
    fill(TODAY.minusDays(10), "150.00", "30", "5", "300");

    // (400 + 150 + 300) / (40 + 10 + 30) = 10.625; a mean of the three ratios would be 11.67.
    assertThat(stats().avgKmPerLiterLast3Fills()).isEqualTo(new BigDecimal("10.63"));
  }

  @Test
  void fewerThanThreeFillsWithARatioUseWhatExists() {
    fill(TODAY.minusDays(20), "100.00", "20", "5", null);
    fill(TODAY.minusDays(10), "150.00", "30", "5", "300");

    assertThat(stats().avgKmPerLiterLast3Fills()).isEqualTo(new BigDecimal("10.00"));
  }

  @Test
  void noFillWithARatioGivesNullRatios() {
    fill(TODAY.minusDays(10), "150.00", "30", "5", null);

    assertThat(stats().avgKmPerLiterLast3Fills()).isNull();
    assertThat(stats().spendPerKmLast90Days()).isNull();
  }

  @Test
  void spendPerKmCoversOnlyTheLast90DaysOfFillsWithARatio() {
    fill(TODAY.minusDays(90), "999.00", "10", "5", "10");
    fill(TODAY.minusDays(89), "100.00", "20", "5", "200");
    fill(TODAY.minusDays(30), "999.00", "20", "5", null);
    fill(TODAY, "200.00", "40", "5", "250");

    // (100 + 200) / (200 + 250) = 0.6667
    assertThat(stats().spendPerKmLast90Days()).isEqualTo(new BigDecimal("0.67"));
  }

  @Test
  void lastFillIsTheLatestFillWithItsPriceAsRecorded() {
    fill(TODAY.minusDays(2), "100.00", "20", "5.899", "200");
    fill(TODAY.minusDays(9), "100.00", "20", "5.100", "200");

    FuelStats.LastFill lastFill = stats().lastFill();

    assertThat(lastFill.date()).isEqualTo(TODAY.minusDays(2));
    assertThat(lastFill.fuelType()).isEqualTo(FuelType.GASOLINA);
    assertThat(lastFill.pricePerLiter()).isEqualByComparingTo("5.899");
  }

  @Test
  void theYearTotalsStartOverOnJanuaryFirst() {
    fill(LocalDate.of(2025, 12, 31), "500.00", "100", "5", null);
    fill(LocalDate.of(2026, 1, 1), "100.00", "20", "5", "200");
    fill(LocalDate.of(2026, 6, 1), "55.50", "11", "5", "100");

    assertThat(stats().spentThisYear()).isEqualTo(new BigDecimal("155.50"));
    assertThat(stats().fillUpsThisYear()).isEqualTo(2);
  }

  @Test
  void aVehicleWithNoFillHasNothingToShow() {
    FuelStats stats = stats();

    assertThat(stats.avgKmPerLiterLast3Fills()).isNull();
    assertThat(stats.spendPerKmLast90Days()).isNull();
    assertThat(stats.lastFill()).isNull();
    assertThat(stats.spentThisYear()).isEqualTo(new BigDecimal("0.00"));
    assertThat(stats.fillUpsThisYear()).isZero();
  }

  @Test
  void anUnknownVehicleIsRejected() {
    assertThatThrownBy(() -> query.statsFor(UUID.randomUUID()))
        .isInstanceOf(VehicleNotFoundException.class);
  }
}
