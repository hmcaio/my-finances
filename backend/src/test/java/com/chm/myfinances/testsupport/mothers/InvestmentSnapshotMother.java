package com.chm.myfinances.testsupport.mothers;

import com.chm.myfinances.domain.investmentsnapshot.InvestmentSnapshot;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

/** A valid {@link InvestmentSnapshot} with a fresh id: the three fields a test varies. */
public final class InvestmentSnapshotMother {

  private InvestmentSnapshotMother() {}

  public static InvestmentSnapshot snapshot(UUID holdingId, LocalDate date, String balance) {
    return snapshot(holdingId, date, new BigDecimal(balance));
  }

  public static InvestmentSnapshot snapshot(UUID holdingId, LocalDate date, BigDecimal balance) {
    return InvestmentSnapshot.create(UUID.randomUUID(), holdingId, date, balance);
  }
}
