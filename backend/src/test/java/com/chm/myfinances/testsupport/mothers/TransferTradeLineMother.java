package com.chm.myfinances.testsupport.mothers;

import com.chm.myfinances.domain.investmentholding.InvestmentHolding;
import com.chm.myfinances.domain.transfer.TradeSide;
import com.chm.myfinances.domain.transfer.TransferTradeLine;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Test data builder for {@link TransferTradeLine}: a one-unit buy at a unit price of one into
 * random accounts and product. A test overrides only the fields its query reads.
 */
public final class TransferTradeLineMother {

  private UUID transferId = UUID.randomUUID();
  private LocalDate date = LocalDate.of(2026, 1, 1);
  private UUID fromAccountId = UUID.randomUUID();
  private UUID toAccountId = UUID.randomUUID();
  private UUID productId = UUID.randomUUID();
  private TradeSide side = TradeSide.BUY;
  private BigDecimal quantity = BigDecimal.ONE;
  private BigDecimal unitPrice = BigDecimal.ONE;
  private BigDecimal resultingBalance;
  private Instant createdAt;

  private TransferTradeLineMother() {}

  public static TransferTradeLineMother tradeLine() {
    return new TransferTradeLineMother();
  }

  /** A buy into {@code holding}: its account receives, its product is traded. */
  public static TransferTradeLineMother buyInto(InvestmentHolding holding) {
    return tradeLine()
        .withToAccountId(holding.getAccountId())
        .withProductId(holding.getProductId());
  }

  public TransferTradeLineMother on(LocalDate date) {
    this.date = date;
    return this;
  }

  public TransferTradeLineMother withFromAccountId(UUID fromAccountId) {
    this.fromAccountId = fromAccountId;
    return this;
  }

  public TransferTradeLineMother withToAccountId(UUID toAccountId) {
    this.toAccountId = toAccountId;
    return this;
  }

  public TransferTradeLineMother withProductId(UUID productId) {
    this.productId = productId;
    return this;
  }

  public TransferTradeLineMother withSide(TradeSide side) {
    this.side = side;
    return this;
  }

  public TransferTradeLineMother withQuantity(BigDecimal quantity) {
    this.quantity = quantity;
    return this;
  }

  public TransferTradeLineMother withUnitPrice(BigDecimal unitPrice) {
    this.unitPrice = unitPrice;
    return this;
  }

  public TransferTradeLineMother withResultingBalance(BigDecimal resultingBalance) {
    this.resultingBalance = resultingBalance;
    return this;
  }

  public TransferTradeLineMother withTransferId(UUID transferId) {
    this.transferId = transferId;
    return this;
  }

  /** The parent transfer's creation time; {@code null} (the default) is a line not stored yet. */
  public TransferTradeLineMother withCreatedAt(Instant createdAt) {
    this.createdAt = createdAt;
    return this;
  }

  public TransferTradeLine build() {
    return new TransferTradeLine(
        transferId,
        date,
        fromAccountId,
        toAccountId,
        productId,
        side,
        quantity,
        unitPrice,
        resultingBalance,
        createdAt);
  }
}
