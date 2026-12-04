package com.chm.myfinances.infrastructure.persistence.transaction;

import static org.assertj.core.api.Assertions.assertThat;

import com.chm.myfinances.domain.account.AccountRepository;
import com.chm.myfinances.domain.account.AccountType;
import com.chm.myfinances.domain.category.Category;
import com.chm.myfinances.domain.category.CategoryRepository;
import com.chm.myfinances.domain.category.CategoryType;
import com.chm.myfinances.domain.institution.InstitutionRepository;
import com.chm.myfinances.domain.investmentholding.InvestmentHolding;
import com.chm.myfinances.domain.investmentholding.InvestmentHoldingRepository;
import com.chm.myfinances.domain.investmentproduct.InvestmentProduct;
import com.chm.myfinances.domain.investmentproduct.InvestmentProductRepository;
import com.chm.myfinances.domain.transaction.FuelDetails;
import com.chm.myfinances.domain.transaction.FuelType;
import com.chm.myfinances.domain.transaction.Transaction;
import com.chm.myfinances.domain.transaction.TransactionDescriptionSuggestion;
import com.chm.myfinances.domain.transaction.TransactionRepository;
import com.chm.myfinances.domain.vehicle.Vehicle;
import com.chm.myfinances.domain.vehicle.VehicleRepository;
import com.chm.myfinances.testsupport.DatabaseIntegrationTest;
import com.chm.myfinances.testsupport.StatementCount;
import com.chm.myfinances.testsupport.mothers.TaxonomySeeder;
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
 * {@link TransactionRepository#findDescriptionSuggestions} against real Postgres (F042): the native
 * {@code DISTINCT ON} query and its {@code unaccent} fold (ADR 0030) cannot be exercised by the
 * fake. Every test starts from an empty {@code transactions} table (deleted inside the test's own
 * rolled-back transaction), since the read has no filter and other tests leave rows behind.
 */
@DatabaseIntegrationTest
class TransactionDescriptionSuggestionsTest {

  private static final LocalDate DAY = LocalDate.of(2097, 3, 10);

  @Autowired private JdbcTemplate jdbcTemplate;
  @Autowired private EntityManager entityManager;
  @Autowired private TransactionRepository transactionRepository;
  @Autowired private CategoryRepository categoryRepository;
  @Autowired private AccountRepository accountRepository;
  @Autowired private InstitutionRepository institutionRepository;
  @Autowired private VehicleRepository vehicleRepository;
  @Autowired private InvestmentProductRepository investmentProductRepository;
  @Autowired private InvestmentHoldingRepository investmentHoldingRepository;

  private UUID marketId;
  private UUID restaurantId;
  private UUID incomeId;
  private UUID checkingId;
  private UUID cardId;
  private UUID debitId;
  private UUID cashId;

  @BeforeEach
  void setUp() {
    jdbcTemplate.update("delete from transactions");
    marketId =
        TestFixtures.category(categoryRepository, "Market Test", CategoryType.EXPENSE).getId();
    restaurantId =
        TestFixtures.category(categoryRepository, "Restaurant Test", CategoryType.EXPENSE).getId();
    incomeId =
        TestFixtures.category(categoryRepository, "Refunds Test", CategoryType.INCOME).getId();
    checkingId =
        TestFixtures.checkingAccount(accountRepository, institutionRepository, "Checking").getId();
    cardId =
        TestFixtures.account(
                accountRepository, institutionRepository, "Card Test", AccountType.CREDIT_CARD)
            .getId();
    debitId = TaxonomySeeder.paymentMethod(jdbcTemplate, "Debit Suggest Test").getId();
    cashId = TaxonomySeeder.paymentMethod(jdbcTemplate, "Cash Suggest Test").getId();
  }

  private Transaction save(
      LocalDate date, String description, UUID categoryId, UUID accountId, UUID paymentMethodId) {
    return transactionRepository.save(
        Transaction.create(
            UUID.randomUUID(),
            date,
            BigDecimal.TEN,
            categoryId,
            categoryId.equals(incomeId) ? CategoryType.INCOME : CategoryType.EXPENSE,
            accountId,
            paymentMethodId,
            null,
            description,
            null));
  }

  private List<TransactionDescriptionSuggestion> suggestions() {
    entityManager.flush();
    entityManager.clear();
    return transactionRepository.findDescriptionSuggestions(100);
  }

  @Test
  void anEmptyHistoryGivesAnEmptyList() {
    assertThat(suggestions()).isEmpty();
  }

  @Test
  void keepsTheLatestTransactionOfEachDescriptionAndCategory() {
    save(DAY, "Bakery", marketId, checkingId, debitId);
    save(DAY.plusDays(1), "Bakery", marketId, cardId, cashId);
    save(DAY.plusDays(2), "Bakery", restaurantId, checkingId, debitId);

    assertThat(suggestions())
        .containsExactly(
            new TransactionDescriptionSuggestion(
                "Bakery", restaurantId, checkingId, debitId, null, null),
            new TransactionDescriptionSuggestion("Bakery", marketId, cardId, cashId, null, null));
  }

  @Test
  void caseAccentAndOuterSpaceVariantsMergeIntoTheLatestSpelling() {
    save(DAY, "Café da manhã", marketId, checkingId, debitId);
    save(DAY.plusDays(1), "  cafe DA MANHA ", marketId, checkingId, debitId);
    save(DAY.plusDays(2), "CAFÉ da Manhã", marketId, cardId, cashId);

    assertThat(suggestions())
        .containsExactly(
            new TransactionDescriptionSuggestion(
                "CAFÉ da Manhã", marketId, cardId, cashId, null, null));
  }

  @Test
  void ordersNewestFirstByDateThenCreationThenId() {
    save(DAY, "Rent", marketId, checkingId, debitId);
    save(DAY.plusDays(5), "Gym", marketId, checkingId, debitId);
    Transaction first = save(DAY.plusDays(3), "Pharmacy", marketId, checkingId, debitId);
    Transaction second = save(DAY.plusDays(3), "Parking", marketId, checkingId, debitId);
    entityManager.flush();
    jdbcTemplate.update(
        "update transactions set created_at = created_at - interval '1 hour' where id = ?",
        first.getId());

    assertThat(suggestions())
        .extracting(TransactionDescriptionSuggestion::description)
        .containsExactly("Gym", second.getDescription(), first.getDescription(), "Rent");
  }

  @Test
  void leavesOutHoldingLinkedTransactions() {
    InvestmentProduct product =
        investmentProductRepository.save(
            InvestmentProduct.create(
                UUID.randomUUID(),
                TaxonomySeeder.investmentCategory(jdbcTemplate, "Variable Income Suggest Test")
                    .getId(),
                null,
                "HGLG11 Suggest Test",
                null));
    UUID brokerId =
        TestFixtures.account(
                accountRepository,
                institutionRepository,
                "Broker Suggest Test",
                AccountType.INVESTMENT)
            .getId();
    InvestmentHolding holding =
        investmentHoldingRepository.save(
            InvestmentHolding.create(UUID.randomUUID(), product.getId(), brokerId, null));
    transactionRepository.save(
        Transaction.create(
            UUID.randomUUID(),
            DAY,
            BigDecimal.ONE,
            incomeId,
            CategoryType.INCOME,
            checkingId,
            debitId,
            null,
            "HGLG11 dividend",
            null,
            null,
            holding.getId()));
    save(DAY, "Refund", incomeId, checkingId, debitId);

    assertThat(suggestions())
        .extracting(TransactionDescriptionSuggestion::description)
        .containsExactly("Refund");
  }

  @Test
  void carriesTheVehicleAndFuelTypeOfAFuelPurchase() {
    UUID fuelCategoryId =
        categoryRepository.findAll().stream()
            .filter(Category::isFuelCategory)
            .findFirst()
            .orElseThrow()
            .getId();
    UUID vehicleId =
        vehicleRepository.save(Vehicle.create(UUID.randomUUID(), "Civic Suggest Test")).getId();
    transactionRepository.save(
        Transaction.create(
            UUID.randomUUID(),
            DAY,
            new BigDecimal("200.00"),
            fuelCategoryId,
            CategoryType.EXPENSE,
            cardId,
            cashId,
            null,
            "Shell",
            null,
            new FuelDetails(
                vehicleId,
                FuelType.ETANOL,
                new BigDecimal("40.000"),
                new BigDecimal("5.000"),
                null,
                null)));

    assertThat(suggestions())
        .containsExactly(
            new TransactionDescriptionSuggestion(
                "Shell", fuelCategoryId, cardId, cashId, vehicleId, FuelType.ETANOL));
  }

  @Test
  void keepsOnlyTheNewestRowsUpToTheLimit() {
    for (int i = 0; i < 3; i++) {
      save(DAY.plusDays(i), "Row " + i, marketId, checkingId, debitId);
    }
    entityManager.flush();
    entityManager.clear();

    assertThat(transactionRepository.findDescriptionSuggestions(2))
        .extracting(TransactionDescriptionSuggestion::description)
        .containsExactly("Row 2", "Row 1");
  }

  @Test
  void readsInOneStatementWhateverTheRowCount() {
    save(DAY, "One", marketId, checkingId, debitId);
    long withOne = countStatementsOfTheRead();
    for (int i = 0; i < 30; i++) {
      save(DAY.plusDays(i), "Row " + i, i % 2 == 0 ? marketId : restaurantId, cardId, cashId);
    }

    long withMany = countStatementsOfTheRead();

    assertThat(withMany).isEqualTo(withOne).isEqualTo(1);
  }

  private long countStatementsOfTheRead() {
    entityManager.flush();
    entityManager.clear();
    return StatementCount.of(
        entityManager, () -> transactionRepository.findDescriptionSuggestions(100));
  }
}
