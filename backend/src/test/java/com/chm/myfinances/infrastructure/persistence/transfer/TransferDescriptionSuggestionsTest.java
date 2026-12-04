package com.chm.myfinances.infrastructure.persistence.transfer;

import static org.assertj.core.api.Assertions.assertThat;

import com.chm.myfinances.domain.account.AccountRepository;
import com.chm.myfinances.domain.account.AccountType;
import com.chm.myfinances.domain.institution.InstitutionRepository;
import com.chm.myfinances.domain.investmentcategory.InvestmentCategoryRepository;
import com.chm.myfinances.domain.investmentproduct.InvestmentProduct;
import com.chm.myfinances.domain.investmentproduct.InvestmentProductRepository;
import com.chm.myfinances.domain.transfer.TradeConfirmation;
import com.chm.myfinances.domain.transfer.TradeConfirmationLine;
import com.chm.myfinances.domain.transfer.TradeSide;
import com.chm.myfinances.domain.transfer.Transfer;
import com.chm.myfinances.domain.transfer.TransferDescriptionSuggestion;
import com.chm.myfinances.domain.transfer.TransferRepository;
import com.chm.myfinances.testsupport.DatabaseIntegrationTest;
import com.chm.myfinances.testsupport.StatementCount;
import com.chm.myfinances.testsupport.mothers.TestFixtures;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * {@link TransferRepository#findDescriptionSuggestions} against real Postgres (F042). Every test
 * starts from an empty {@code transfers} table (deleted inside the test's own rolled-back
 * transaction; the trade lines cascade), since the read has no filter.
 */
@DatabaseIntegrationTest
class TransferDescriptionSuggestionsTest {

  private static final LocalDate DAY = LocalDate.of(2097, 4, 10);

  @Autowired private JdbcTemplate jdbcTemplate;
  @Autowired private EntityManager entityManager;
  @Autowired private TransferRepository transferRepository;
  @Autowired private AccountRepository accountRepository;
  @Autowired private InstitutionRepository institutionRepository;
  @Autowired private InvestmentCategoryRepository investmentCategoryRepository;
  @Autowired private InvestmentProductRepository investmentProductRepository;

  private UUID checkingId;
  private UUID savingsId;
  private UUID cardId;

  @BeforeEach
  void setUp() {
    jdbcTemplate.update("delete from transfers");
    checkingId = account("Checking", AccountType.CHECKING);
    savingsId = account("Savings", AccountType.SAVINGS);
    cardId = account("Card Test", AccountType.CREDIT_CARD);
  }

  private UUID account(String name, AccountType type) {
    return TestFixtures.account(accountRepository, institutionRepository, name, type).getId();
  }

  private Transfer save(LocalDate date, String description, UUID fromId, UUID toId) {
    return transferRepository.save(
        Transfer.create(UUID.randomUUID(), date, fromId, toId, BigDecimal.TEN, description, null));
  }

  private List<TransferDescriptionSuggestion> suggestions() {
    entityManager.flush();
    entityManager.clear();
    return transferRepository.findDescriptionSuggestions(100);
  }

  @Test
  void anEmptyHistoryGivesAnEmptyList() {
    assertThat(suggestions()).isEmpty();
  }

  @Test
  void keepsTheLatestTransferOfEachDescriptionWhateverItsAccounts() {
    save(DAY, "Card bill", checkingId, cardId);
    save(DAY.plusDays(1), "Card bill", savingsId, cardId);

    assertThat(suggestions())
        .containsExactly(new TransferDescriptionSuggestion("Card bill", savingsId, cardId));
  }

  @Test
  void caseAccentAndOuterSpaceVariantsMergeIntoTheLatestSpelling() {
    save(DAY, "Poupança", checkingId, savingsId);
    save(DAY.plusDays(2), " POUPANCA  ", checkingId, savingsId);
    save(DAY.plusDays(1), "poupança", savingsId, checkingId);

    assertThat(suggestions())
        .containsExactly(new TransferDescriptionSuggestion(" POUPANCA  ", checkingId, savingsId));
  }

  @Test
  void ordersNewestFirstByDateThenCreationThenId() {
    save(DAY, "Oldest", checkingId, savingsId);
    save(DAY.plusDays(4), "Newest", checkingId, savingsId);
    Transfer earlier = save(DAY.plusDays(2), "Created first", checkingId, savingsId);
    save(DAY.plusDays(2), "Created second", checkingId, savingsId);
    entityManager.flush();
    jdbcTemplate.update(
        "update transfers set created_at = created_at - interval '1 hour' where id = ?",
        earlier.getId());

    assertThat(suggestions())
        .extracting(TransferDescriptionSuggestion::description)
        .containsExactly("Newest", "Created second", "Created first", "Oldest");
  }

  @Test
  void leavesOutTradeConfirmations() {
    UUID brokerId = account("Broker Suggest Test", AccountType.INVESTMENT);
    UUID productId =
        investmentProductRepository
            .save(
                InvestmentProduct.create(
                    UUID.randomUUID(),
                    investmentCategoryRepository.findAll().get(0).getId(),
                    null,
                    "Product Suggest Test",
                    null))
            .getId();
    transferRepository.save(
        Transfer.createTradeConfirmation(
            UUID.randomUUID(),
            DAY,
            checkingId,
            brokerId,
            "Buy Product",
            null,
            BigDecimal.ZERO,
            TradeConfirmation.of(
                List.of(
                    new TradeConfirmationLine(
                        productId, TradeSide.BUY, BigDecimal.ONE, BigDecimal.TEN, null, false)))));
    save(DAY, "Savings top-up", checkingId, savingsId);

    assertThat(suggestions())
        .extracting(TransferDescriptionSuggestion::description)
        .containsExactly("Savings top-up");
  }

  @Test
  void keepsOnlyTheNewestRowsUpToTheLimit() {
    for (int i = 0; i < 3; i++) {
      save(DAY.plusDays(i), "Row " + i, checkingId, savingsId);
    }
    entityManager.flush();
    entityManager.clear();

    assertThat(transferRepository.findDescriptionSuggestions(2))
        .extracting(TransferDescriptionSuggestion::description)
        .containsExactly("Row 2", "Row 1");
  }

  @Test
  void readsInOneStatementWhateverTheRowCount() {
    save(DAY, "One", checkingId, savingsId);
    long withOne = countStatementsOfTheRead();
    for (int i = 0; i < 30; i++) {
      save(DAY.plusDays(i), "Row " + i, savingsId, cardId);
    }

    long withMany = countStatementsOfTheRead();

    assertThat(withMany).isEqualTo(withOne).isEqualTo(1);
  }

  private long countStatementsOfTheRead() {
    entityManager.flush();
    entityManager.clear();
    return StatementCount.of(
        entityManager, () -> transferRepository.findDescriptionSuggestions(100));
  }
}
