package com.chm.myfinances.application.transaction;

import com.chm.myfinances.application.vehicle.VehicleService;
import com.chm.myfinances.domain.transaction.FuelDetails;
import com.chm.myfinances.domain.transaction.Transaction;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import java.util.function.Function;
import org.springframework.stereotype.Service;

/**
 * Per-vehicle fuel statistics, computed on read (F046, ADR 0038). Ratios are total over total, so
 * each fill-up weighs by its litres or km, and only fill-ups {@link FuelRatiosQuery} has a ratio
 * for count towards them.
 */
@Service
public class FuelStatsQuery {

  private static final int KM_PER_LITER_FILLS = 3;
  private static final int SPEND_PER_KM_DAYS = 90;
  private static final int SCALE = 2;

  private final VehicleService vehicleService;
  private final TransactionService transactionService;
  private final Clock clock;

  public FuelStatsQuery(
      VehicleService vehicleService, TransactionService transactionService, Clock clock) {
    this.vehicleService = vehicleService;
    this.transactionService = transactionService;
    this.clock = clock;
  }

  public FuelStats statsFor(UUID vehicleId) {
    vehicleService.findById(vehicleId);
    LocalDate today = LocalDate.now(clock);
    List<Transaction> history = transactionService.findFuelHistory(vehicleId, null, null);
    List<Transaction> withRatio =
        history.stream().filter(t -> FuelRatiosQuery.ratiosFor(t).kmPerLiter() != null).toList();
    List<Transaction> latestWithRatio =
        withRatio.subList(Math.max(0, withRatio.size() - KM_PER_LITER_FILLS), withRatio.size());
    // The window's days include today.
    LocalDate windowStart = today.minusDays(SPEND_PER_KM_DAYS - 1);
    List<Transaction> recent =
        withRatio.stream()
            .filter(t -> !t.getDate().isBefore(windowStart) && !t.getDate().isAfter(today))
            .toList();
    List<Transaction> thisYear =
        history.stream().filter(t -> t.getDate().getYear() == today.getYear()).toList();
    return new FuelStats(
        ratio(latestWithRatio, t -> details(t).kmSinceLastFill(), t -> details(t).liters()),
        ratio(recent, Transaction::getAmount, t -> details(t).kmSinceLastFill()),
        lastFill(history),
        sum(thisYear, Transaction::getAmount).setScale(SCALE, RoundingMode.HALF_UP),
        thisYear.size());
  }

  private static FuelDetails details(Transaction transaction) {
    return transaction.getFuelDetails();
  }

  private static FuelStats.LastFill lastFill(List<Transaction> history) {
    if (history.isEmpty()) {
      return null;
    }
    Transaction latest = history.get(history.size() - 1);
    return new FuelStats.LastFill(
        latest.getDate(), details(latest).fuelType(), details(latest).pricePerLiter());
  }

  private static BigDecimal ratio(
      List<Transaction> fills,
      Function<Transaction, BigDecimal> numerator,
      Function<Transaction, BigDecimal> denominator) {
    if (fills.isEmpty()) {
      return null;
    }
    return sum(fills, numerator).divide(sum(fills, denominator), SCALE, RoundingMode.HALF_UP);
  }

  private static BigDecimal sum(List<Transaction> fills, Function<Transaction, BigDecimal> figure) {
    return fills.stream().map(figure).reduce(BigDecimal.ZERO, BigDecimal::add);
  }
}
