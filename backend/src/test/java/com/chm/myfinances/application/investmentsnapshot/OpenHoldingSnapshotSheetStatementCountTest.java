package com.chm.myfinances.application.investmentsnapshot;

import static org.assertj.core.api.Assertions.assertThat;

import com.chm.myfinances.domain.account.Account;
import com.chm.myfinances.domain.account.AccountRepository;
import com.chm.myfinances.domain.account.AccountType;
import com.chm.myfinances.domain.institution.InstitutionRepository;
import com.chm.myfinances.domain.investmentholding.InvestmentHolding;
import com.chm.myfinances.domain.investmentholding.InvestmentHoldingRepository;
import com.chm.myfinances.domain.investmentproduct.InvestmentProduct;
import com.chm.myfinances.domain.investmentproduct.InvestmentProductRepository;
import com.chm.myfinances.domain.transfer.TradeConfirmation;
import com.chm.myfinances.domain.transfer.TradeConfirmationLine;
import com.chm.myfinances.domain.transfer.TradeSide;
import com.chm.myfinances.domain.transfer.Transfer;
import com.chm.myfinances.domain.transfer.TransferRepository;
import com.chm.myfinances.testsupport.DatabaseIntegrationTest;
import com.chm.myfinances.testsupport.StatementCount;
import com.chm.myfinances.testsupport.mothers.TaxonomySeeder;
import com.chm.myfinances.testsupport.mothers.TestFixtures;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * The snapshot sheet read stays a constant number of statements, whatever the holdings and trades
 * behind its {@code needsSnapshot} flag (F046).
 */
@DatabaseIntegrationTest
class OpenHoldingSnapshotSheetStatementCountTest {

  @Autowired private OpenHoldingSnapshotSheetQuery query;
  @Autowired private AccountRepository accountRepository;
  @Autowired private InstitutionRepository institutionRepository;
  @Autowired private InvestmentProductRepository productRepository;
  @Autowired private InvestmentHoldingRepository holdingRepository;
  @Autowired private TransferRepository transferRepository;
  @Autowired private JdbcTemplate jdbcTemplate;
  @Autowired private EntityManager entityManager;

  @Test
  void theStatementCountDoesNotGrowWithHoldingsOrTrades() {
    UUID cash =
        TestFixtures.checkingAccount(accountRepository, institutionRepository, "Sheet Count Cash")
            .getId();
    Account broker =
        TestFixtures.account(
            accountRepository, institutionRepository, "Sheet Count Broker", AccountType.INVESTMENT);
    UUID category = TaxonomySeeder.investmentCategory(jdbcTemplate, "Sheet Count Category").getId();
    addBoughtHoldings(category, cash, broker.getId(), 0, 2);
    long few = statements();

    addBoughtHoldings(category, cash, broker.getId(), 2, 12);

    assertThat(statements()).isEqualTo(few);
  }

  private void addBoughtHoldings(UUID category, UUID cash, UUID broker, int from, int to) {
    for (int i = from; i < to; i++) {
      UUID product =
          productRepository
              .save(
                  InvestmentProduct.create(
                      UUID.randomUUID(), category, null, "Sheet Count " + i, null))
              .getId();
      holdingRepository.save(InvestmentHolding.create(UUID.randomUUID(), product, broker, null));
      transferRepository.save(
          Transfer.createTradeConfirmation(
              UUID.randomUUID(),
              LocalDate.of(2026, 1, 10),
              cash,
              broker,
              "Buy",
              null,
              BigDecimal.ZERO,
              TradeConfirmation.of(
                  List.of(
                      new TradeConfirmationLine(
                          product, TradeSide.BUY, BigDecimal.ONE, BigDecimal.TEN, null, false)))));
    }
  }

  private long statements() {
    entityManager.flush();
    entityManager.clear();
    return StatementCount.of(entityManager, query::openHoldings);
  }
}
