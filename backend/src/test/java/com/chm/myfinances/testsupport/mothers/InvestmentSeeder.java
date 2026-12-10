package com.chm.myfinances.testsupport.mothers;

import static com.chm.myfinances.testsupport.Decimals.bd;

import com.chm.myfinances.domain.account.AccountRepository;
import com.chm.myfinances.domain.account.AccountType;
import com.chm.myfinances.domain.institution.InstitutionRepository;
import com.chm.myfinances.domain.investmentholding.InvestmentHolding;
import com.chm.myfinances.domain.investmentholding.InvestmentHoldingRepository;
import com.chm.myfinances.domain.investmentopeningposition.InvestmentOpeningPosition;
import com.chm.myfinances.domain.investmentopeningposition.InvestmentOpeningPositionRepository;
import com.chm.myfinances.domain.investmentproduct.InvestmentProduct;
import com.chm.myfinances.domain.investmentproduct.InvestmentProductRepository;
import com.chm.myfinances.domain.investmentsnapshot.InvestmentSnapshotRepository;
import com.chm.myfinances.domain.investmentsubcategory.InvestmentSubcategory;
import com.chm.myfinances.domain.investmentsubcategory.InvestmentSubcategoryRepository;
import com.chm.myfinances.domain.transfer.TradeConfirmationLine;
import com.chm.myfinances.domain.transfer.TradeSide;
import com.chm.myfinances.domain.transfer.TransferRepository;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.beans.factory.BeanFactory;

/**
 * Persists investment fixtures through the real repository ports, for the statement-count tests of
 * the investment reads (issue #362). Names carry the given prefix and a running number, so they
 * never collide with a seed row.
 */
public final class InvestmentSeeder {

  private final BeanFactory beans;
  private final String prefix;
  private int sequence;
  private UUID cashAccountId;

  public InvestmentSeeder(BeanFactory beans, String prefix) {
    this.beans = beans;
    this.prefix = prefix;
  }

  public UUID account(AccountType type) {
    return TestFixtures.account(
            beans.getBean(AccountRepository.class),
            beans.getBean(InstitutionRepository.class),
            prefix + " Account " + ++sequence,
            type)
        .getId();
  }

  /** The seeded "REITs (FIIs)" sub-category. */
  public InvestmentSubcategory fiiSubcategory() {
    return beans.getBean(InvestmentSubcategoryRepository.class).findAll().stream()
        .filter(s -> s.getName().equals("REITs (FIIs)"))
        .findFirst()
        .orElseThrow();
  }

  /** A FII product with the given ticker. */
  public UUID fii(String ticker) {
    InvestmentSubcategory subcategory = fiiSubcategory();
    return beans
        .getBean(InvestmentProductRepository.class)
        .save(
            InvestmentProduct.create(
                UUID.randomUUID(),
                subcategory.getInvestmentCategoryId(),
                subcategory.getId(),
                prefix + " Product " + ++sequence,
                null,
                ticker,
                null))
        .getId();
  }

  /** A holding of the product at a new investment account. */
  public InvestmentHolding holding(UUID productId) {
    return beans
        .getBean(InvestmentHoldingRepository.class)
        .save(
            InvestmentHolding.create(
                UUID.randomUUID(), productId, account(AccountType.INVESTMENT), null));
  }

  public void snapshot(InvestmentHolding holding, LocalDate date, String balance) {
    beans
        .getBean(InvestmentSnapshotRepository.class)
        .save(InvestmentSnapshotMother.snapshot(holding.getId(), date, balance));
  }

  /** A one-line BUY confirmation into the holding's account, paid from a checking account. */
  public void buy(InvestmentHolding holding, LocalDate date, String quantity, String unitPrice) {
    if (cashAccountId == null) {
      cashAccountId = account(AccountType.CHECKING);
    }
    beans
        .getBean(TransferRepository.class)
        .save(
            TransferMother.transfer()
                .withDate(date)
                .withDescription(prefix + " buy")
                .withTradeConfirmation(
                    cashAccountId,
                    holding.getAccountId(),
                    BigDecimal.ZERO,
                    new TradeConfirmationLine(
                        holding.getProductId(),
                        TradeSide.BUY,
                        bd(quantity),
                        bd(unitPrice),
                        null,
                        false))
                .build());
  }

  public void openingPosition(
      InvestmentHolding holding, LocalDate asOf, String quantity, String unitPrice) {
    beans
        .getBean(InvestmentOpeningPositionRepository.class)
        .save(
            InvestmentOpeningPosition.create(
                UUID.randomUUID(), holding.getId(), asOf, bd(quantity), bd(unitPrice)));
  }

  /**
   * A holding with a bit of every history: an opening position of 10 x 10.00 on 2026-01-05, a buy
   * of 2 x 25.00 on 2026-02-10, and snapshots of 100.00 on 2026-01-31 and 150.00 on 2026-02-28.
   */
  public InvestmentHolding holdingWithHistory(UUID productId) {
    InvestmentHolding holding = holding(productId);
    openingPosition(holding, LocalDate.of(2026, 1, 5), "10", "10.00");
    buy(holding, LocalDate.of(2026, 2, 10), "2", "25.00");
    snapshot(holding, LocalDate.of(2026, 1, 31), "100.00");
    snapshot(holding, LocalDate.of(2026, 2, 28), "150.00");
    return holding;
  }
}
