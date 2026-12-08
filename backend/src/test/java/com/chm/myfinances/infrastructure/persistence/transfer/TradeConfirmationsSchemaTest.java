package com.chm.myfinances.infrastructure.persistence.transfer;

import static org.assertj.core.api.Assertions.assertThat;

import com.chm.myfinances.testsupport.migration.AbstractSchemaTest;
import org.junit.jupiter.api.Test;

/**
 * Proves the schema {@code V21__trade_confirmations.sql} (F027, ADR 0024) leaves behind: the four
 * flat trade columns are gone from {@code transfers} and {@code taxes} stays. The tests of V21's
 * and {@code V22__backfill_trade_confirmation_taxes.sql}'s one-off backfills of pre-existing trades
 * were retired (issue #89, B6).
 *
 * <p>Runs against the latest schema (see {@link AbstractSchemaTest}).
 */
class TradeConfirmationsSchemaTest extends AbstractSchemaTest {

  @Test
  void transfersNoLongerHasTheFourFlatTradeColumns() throws Exception {
    String columns =
        "SELECT count(*) FROM information_schema.columns"
            + " WHERE table_schema = current_schema() AND table_name = 'transfers'"
            + " AND column_name IN ";
    assertThat(count(columns + "('investment_product_id', 'quantity', 'unit_price')"))
        .as("the flat trade columns should be gone")
        .isZero();
    assertThat(count(columns + "('taxes')")).as("taxes should stay").isEqualTo(1);
  }
}
