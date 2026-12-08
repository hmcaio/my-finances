package com.chm.myfinances.application.transfer;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.chm.myfinances.application.investmentproduct.InvestmentProductNotFoundException;
import com.chm.myfinances.domain.transfer.TradeSide;
import com.chm.myfinances.domain.transfer.TransferTradeLine;
import com.chm.myfinances.testsupport.fakes.FakeInvestmentProductRepository;
import com.chm.myfinances.testsupport.fakes.FakeTransferTradeLineRepository;
import com.chm.myfinances.testsupport.mothers.InvestmentProductMother;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class TradeConfirmationLineQueryTest {

  private final FakeTransferTradeLineRepository lineRepository =
      new FakeTransferTradeLineRepository();
  private final FakeInvestmentProductRepository productRepository =
      new FakeInvestmentProductRepository();
  private final TradeConfirmationLineQuery query =
      new TradeConfirmationLineQuery(lineRepository, productRepository);

  private final UUID productId =
      productRepository.save(InvestmentProductMother.product().build()).getId();

  private TransferTradeLine line(UUID product, LocalDate date) {
    return new TransferTradeLine(
        UUID.randomUUID(),
        date,
        UUID.randomUUID(),
        UUID.randomUUID(),
        product,
        TradeSide.BUY,
        BigDecimal.ONE,
        BigDecimal.TEN,
        BigDecimal.TEN);
  }

  @Test
  void returnsOnlyTheProductsLinesMostRecentFirst() {
    TransferTradeLine march = line(productId, LocalDate.of(2026, 3, 10));
    TransferTradeLine may = line(productId, LocalDate.of(2026, 5, 10));
    TransferTradeLine april = line(productId, LocalDate.of(2026, 4, 10));
    lineRepository.add(march);
    lineRepository.add(may);
    lineRepository.add(april);
    lineRepository.add(line(UUID.randomUUID(), LocalDate.of(2026, 6, 10)));

    assertThat(query.findByProduct(productId)).containsExactly(may, april, march);
  }

  @Test
  void aProductWithNoTradesHasNoLines() {
    assertThat(query.findByProduct(productId)).isEmpty();
  }

  @Test
  void anUnknownProductThrowsNotFound() {
    assertThatThrownBy(() -> query.findByProduct(UUID.randomUUID()))
        .isInstanceOf(InvestmentProductNotFoundException.class);
  }
}
