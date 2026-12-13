package com.chm.myfinances.infrastructure.web.ledger;

import static org.assertj.core.api.Assertions.assertThat;

import com.chm.myfinances.application.ledger.LedgerEntry.TransactionEntry;
import com.chm.myfinances.application.ledger.LedgerEntry.TransferEntry;
import com.chm.myfinances.domain.transaction.FuelDetails;
import com.chm.myfinances.domain.transaction.FuelType;
import com.chm.myfinances.testsupport.mothers.TransactionMother;
import com.chm.myfinances.testsupport.mothers.TransferMother;
import java.math.BigDecimal;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** F045: a fuel purchase's row shows its litres. */
class LedgerEntryResponseTest {

  @Test
  void litersComeWithAFuelPurchaseOnly() {
    FuelDetails fuel =
        new FuelDetails(
            UUID.randomUUID(),
            FuelType.ETANOL,
            new BigDecimal("32.400"),
            new BigDecimal("4.199"),
            null,
            null);

    assertThat(liters(TransactionMother.expense().withFuelDetails(fuel))).isEqualTo("32.400");
    assertThat(liters(TransactionMother.expense())).isEqualTo("null");
    assertThat(
            LedgerEntryResponse.from(new TransferEntry(TransferMother.transfer().build()), Map.of())
                .liters())
        .isNull();
  }

  private static String liters(TransactionMother mother) {
    return String.valueOf(
        LedgerEntryResponse.from(new TransactionEntry(mother.build()), Map.of()).liters());
  }
}
