package com.chm.myfinances.infrastructure.web;

import static com.chm.myfinances.testsupport.Decimals.bd;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.chm.myfinances.domain.account.Account;
import com.chm.myfinances.domain.account.AccountRepository;
import com.chm.myfinances.domain.account.AccountType;
import com.chm.myfinances.domain.budget.Budget;
import com.chm.myfinances.domain.budget.BudgetRepository;
import com.chm.myfinances.domain.budget.BudgetVersion;
import com.chm.myfinances.domain.budget.BudgetVersionRepository;
import com.chm.myfinances.domain.category.Category;
import com.chm.myfinances.domain.category.CategoryRepository;
import com.chm.myfinances.domain.category.CategoryType;
import com.chm.myfinances.domain.goal.Goal;
import com.chm.myfinances.domain.goal.GoalAllocation;
import com.chm.myfinances.domain.goal.GoalAllocationRepository;
import com.chm.myfinances.domain.goal.GoalRepository;
import com.chm.myfinances.domain.institution.InstitutionRepository;
import com.chm.myfinances.domain.investmentholding.InvestmentHolding;
import com.chm.myfinances.domain.investmentholding.InvestmentHoldingRepository;
import com.chm.myfinances.domain.investmentproduct.InvestmentProduct;
import com.chm.myfinances.domain.investmentproduct.InvestmentProductRepository;
import com.chm.myfinances.domain.investmentsubcategory.InvestmentSubcategory;
import com.chm.myfinances.domain.investmentsubcategory.InvestmentSubcategoryRepository;
import com.chm.myfinances.domain.recurringtemplate.PendingRecurringOccurrence;
import com.chm.myfinances.domain.recurringtemplate.PendingRecurringOccurrenceRepository;
import com.chm.myfinances.domain.recurringtemplate.RecurringTemplate;
import com.chm.myfinances.domain.recurringtemplate.RecurringTemplateRepository;
import com.chm.myfinances.domain.recurringtemplate.RecurringTemplateVersion;
import com.chm.myfinances.domain.recurringtemplate.RecurringTemplateVersionRepository;
import com.chm.myfinances.domain.transaction.FuelDetails;
import com.chm.myfinances.domain.transaction.FuelType;
import com.chm.myfinances.domain.transaction.Transaction;
import com.chm.myfinances.domain.transaction.TransactionRepository;
import com.chm.myfinances.domain.transfer.TradeConfirmationLine;
import com.chm.myfinances.domain.transfer.TradeSide;
import com.chm.myfinances.domain.transfer.Transfer;
import com.chm.myfinances.domain.transfer.TransferRepository;
import com.chm.myfinances.domain.vehicle.Vehicle;
import com.chm.myfinances.domain.vehicle.VehicleRepository;
import com.chm.myfinances.testsupport.mothers.GoalMother;
import com.chm.myfinances.testsupport.mothers.TaxonomySeeder;
import com.chm.myfinances.testsupport.mothers.TestFixtures;
import com.chm.myfinances.testsupport.mothers.TestInstitutions;
import com.chm.myfinances.testsupport.mothers.TransferMother;
import com.chm.myfinances.testsupport.web.JsonSupport;
import com.chm.myfinances.testsupport.web.MockMvcSupport;
import com.chm.myfinances.testsupport.web.WebIntegrationTest;
import com.fasterxml.jackson.databind.JsonNode;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.context.WebApplicationContext;

/**
 * Every list keeps its documented order after a row is updated (issue #385, {@code
 * docs/conventions/list-order.md}): Postgres hands an updated row back last unless the read orders
 * it. Rows are inserted against that order, so insertion order cannot pass for it.
 */
@WebIntegrationTest
class ListOrderTest {

  private static final LocalDate DAY = LocalDate.of(2026, 3, 10);

  @Autowired private WebApplicationContext webApplicationContext;
  @Autowired private EntityManager entityManager;
  @Autowired private JdbcTemplate jdbc;
  @Autowired private InstitutionRepository institutionRepository;
  @Autowired private AccountRepository accountRepository;
  @Autowired private CategoryRepository categoryRepository;
  @Autowired private VehicleRepository vehicleRepository;
  @Autowired private BudgetRepository budgetRepository;
  @Autowired private BudgetVersionRepository budgetVersionRepository;
  @Autowired private RecurringTemplateRepository templateRepository;
  @Autowired private RecurringTemplateVersionRepository templateVersionRepository;
  @Autowired private PendingRecurringOccurrenceRepository pendingRepository;
  @Autowired private TransactionRepository transactionRepository;
  @Autowired private TransferRepository transferRepository;
  @Autowired private InvestmentProductRepository productRepository;
  @Autowired private InvestmentSubcategoryRepository subcategoryRepository;
  @Autowired private InvestmentHoldingRepository holdingRepository;
  @Autowired private GoalRepository goalRepository;
  @Autowired private GoalAllocationRepository allocationRepository;

  private MockMvc mockMvc;

  @BeforeEach
  void setUp() {
    mockMvc = MockMvcSupport.build(webApplicationContext);
  }

  @Test
  void accountsComeBackInIdOrder() throws Exception {
    Account third = account(id(3), "Order C", AccountType.CHECKING);
    account(id(2), "Order B", AccountType.CHECKING);
    account(id(1), "Order A", AccountType.CHECKING);
    flush();

    third.edit("Order C renamed", third.getInstitutionId());
    accountRepository.save(third);

    assertInIdOrder(ids("/api/accounts", "id"), id(1), id(2), id(3));
  }

  @Test
  void categoriesComeBackInIdOrder() throws Exception {
    Category third = category(id(3), "Order C", CategoryType.EXPENSE);
    category(id(2), "Order B", CategoryType.EXPENSE);
    category(id(1), "Order A", CategoryType.EXPENSE);
    flush();

    third.rename("Order C renamed");
    categoryRepository.save(third);

    assertInIdOrder(ids("/api/categories", "id"), id(1), id(2), id(3));
  }

  @Test
  void vehiclesComeBackInIdOrder() throws Exception {
    Vehicle third = vehicleRepository.save(Vehicle.create(id(3), "Order C"));
    vehicleRepository.save(Vehicle.create(id(2), "Order B"));
    vehicleRepository.save(Vehicle.create(id(1), "Order A"));
    flush();

    third.rename("Order C renamed");
    vehicleRepository.save(third);

    assertInIdOrder(ids("/api/vehicles", "id"), id(1), id(2), id(3));
  }

  @Test
  void paymentMethodsComeBackInIdOrder() throws Exception {
    UUID updated = TaxonomySeeder.paymentMethod(jdbc, "Order Method").getId();
    jdbc.update("UPDATE payment_methods SET name = 'Order Method 2' WHERE id = ?", updated);

    assertInIdOrder(ids("/api/payment-methods", "id"), updated);
  }

  @Test
  void investmentSegmentsComeBackInIdOrder() throws Exception {
    UUID updated = TaxonomySeeder.investmentSegment(jdbc, "Order Segment").getId();
    jdbc.update("UPDATE investment_segments SET name = 'Order Segment 2' WHERE id = ?", updated);

    assertInIdOrder(ids("/api/investment-segments", "id"), updated);
  }

  @Test
  void budgetsAndTheBudgetReportComeBackInBudgetIdOrder() throws Exception {
    YearMonth month = YearMonth.from(DAY);
    List<UUID> categoryIds = new ArrayList<>();
    List<BudgetVersion> versions = new ArrayList<>();
    for (int n = 3; n >= 1; n--) {
      Category category = category(UUID.randomUUID(), "Order Budget " + n, CategoryType.EXPENSE);
      categoryIds.add(0, category.getId());
      budgetRepository.save(Budget.create(id(n), category.getId()));
      versions.add(
          budgetVersionRepository.save(
              BudgetVersion.create(UUID.randomUUID(), id(n), bd("100.00"), month)));
    }
    flush();

    jdbc.update("UPDATE budgets SET last_modified_at = now() WHERE id = ?", id(3));
    versions.get(0).updateCap(bd("150.00"));
    budgetVersionRepository.save(versions.get(0));

    assertInIdOrder(ids("/api/budgets", "id"), id(1), id(2), id(3));
    assertThat(values("/api/budgets/report?month=" + month, "lines", "categoryId"))
        .containsSubsequence(categoryIds);
  }

  @Test
  void recurringTemplatesComeBackInIdOrder() throws Exception {
    RecurringTemplate third = template(id(3), "Order C");
    template(id(2), "Order B");
    template(id(1), "Order A");
    flush();

    jdbc.update(
        "UPDATE recurring_templates SET description = 'Order C renamed' WHERE id = ?",
        third.getId());

    assertInIdOrder(ids("/api/recurring-templates", "id"), id(1), id(2), id(3));
  }

  @Test
  void pendingOccurrencesComeBackByDueDateThenId() throws Exception {
    pending(id(1), DAY.plusMonths(1));
    pending(id(3), DAY);
    pending(id(2), DAY);
    flush();

    jdbc.update(
        "UPDATE pending_recurring_occurrences SET last_modified_at = now() WHERE id = ?", id(2));

    assertThat(ids("/api/recurring-templates/pending", "id"))
        .containsSubsequence(id(2), id(3), id(1));
  }

  @Test
  void holdingsOfAProductAndOfAnAccountComeBackInIdOrder() throws Exception {
    UUID accountId = account(UUID.randomUUID(), "Order Broker", AccountType.INVESTMENT).getId();
    UUID productId = product(UUID.randomUUID(), "Order Product", null);
    List<InvestmentHolding> ofAccount = new ArrayList<>();
    for (int n = 3; n >= 1; n--) {
      ofAccount.add(holding(id(n), product(UUID.randomUUID(), "Order Held " + n, null), accountId));
    }
    for (int n = 6; n >= 4; n--) {
      UUID other = account(UUID.randomUUID(), "Order Broker " + n, AccountType.INVESTMENT).getId();
      holding(id(n), productId, other);
    }
    flush();

    jdbc.update(
        "UPDATE investment_holdings SET additional_notes = 'edited' WHERE id IN (?, ?)",
        ofAccount.get(0).getId(),
        id(6));

    assertThat(ids("/api/investment-holdings?accountId=" + accountId, "id"))
        .containsExactly(id(1), id(2), id(3));
    assertThat(ids("/api/investment-holdings?productId=" + productId, "id"))
        .containsExactly(id(4), id(5), id(6));
  }

  @Test
  void dividendsComeBackNewestFirstWithinADay() throws Exception {
    UUID holdingId =
        holding(
                UUID.randomUUID(),
                product(UUID.randomUUID(), "Order Payer", "PAY11"),
                account(UUID.randomUUID(), "Order Broker", AccountType.INVESTMENT).getId())
            .getId();
    Category dividends =
        categoryRepository.findAll().stream()
            .filter(Category::isDividendCategory)
            .findFirst()
            .orElseThrow();
    List<Transaction> entered = new ArrayList<>();
    for (int i = 0; i < 3; i++) {
      entered.add(
          transaction(dividends.getId(), CategoryType.INCOME, cashAccount(), null, holdingId));
    }
    List<UUID> oldestFirst =
        stampCreatedAt("transactions", entered.stream().map(Transaction::getId).toList());

    jdbc.update(
        "UPDATE transactions SET description = 'edited' WHERE id = ?", entered.get(0).getId());

    assertThat(ids("/api/fii/dividends?productId=" + productOf(holdingId), "transactionId"))
        .containsExactlyElementsOf(oldestFirst.reversed());
  }

  @Test
  void fuelHistoryComesBackOldestFirstWithinADay() throws Exception {
    UUID vehicleId = vehicleRepository.save(Vehicle.create(UUID.randomUUID(), "Order Car")).getId();
    Category fuel =
        categoryRepository.findAll().stream()
            .filter(Category::isFuelCategory)
            .findFirst()
            .orElseThrow();
    UUID accountId = cashAccount();
    FuelDetails details =
        new FuelDetails(vehicleId, FuelType.GASOLINA, bd("40.000"), bd("5.000"), null, null);
    List<UUID> entered = new ArrayList<>();
    for (int i = 0; i < 3; i++) {
      entered.add(
          transaction(fuel.getId(), CategoryType.EXPENSE, accountId, details, null).getId());
    }
    List<UUID> oldestFirst = stampCreatedAt("transactions", entered);

    jdbc.update("UPDATE transactions SET description = 'edited' WHERE id = ?", entered.get(0));

    assertThat(ids("/api/vehicles/" + vehicleId + "/fuel-history", "id"))
        .containsExactlyElementsOf(oldestFirst);
  }

  @Test
  void tradeConfirmationLinesComeBackNewestFirstWithinADay() throws Exception {
    UUID cash = cashAccount();
    UUID broker = account(UUID.randomUUID(), "Order Broker", AccountType.INVESTMENT).getId();
    UUID productId = product(UUID.randomUUID(), "Order Traded", null);
    List<Transfer> entered = new ArrayList<>();
    for (int i = 0; i < 3; i++) {
      entered.add(
          transferRepository.save(
              TransferMother.transfer()
                  .withDate(DAY)
                  .withTradeConfirmation(
                      cash,
                      broker,
                      BigDecimal.ZERO,
                      new TradeConfirmationLine(
                          productId, TradeSide.BUY, bd("1"), bd("10.00"), null, false))
                  .build()));
    }
    List<UUID> oldestFirst =
        stampCreatedAt("transfers", entered.stream().map(Transfer::getId).toList());

    // Saving a transfer again replaces its lines, as an edit does.
    transferRepository.save(entered.get(0));

    assertThat(ids("/api/trade-confirmation-lines?productId=" + productId, "transferId"))
        .containsExactlyElementsOf(oldestFirst.reversed());
  }

  @Test
  void pagedTransactionsComeBackNewestFirstAcrossPages() throws Exception {
    UUID accountId = cashAccount();
    UUID categoryId = category(UUID.randomUUID(), "Order Spend", CategoryType.EXPENSE).getId();
    List<UUID> entered = new ArrayList<>();
    for (int i = 0; i < 3; i++) {
      entered.add(transaction(categoryId, CategoryType.EXPENSE, accountId, null, null).getId());
    }
    List<UUID> newestFirst = stampCreatedAt("transactions", entered).reversed();

    jdbc.update("UPDATE transactions SET description = 'edited' WHERE id = ?", entered.get(0));

    String url = "/api/transactions?size=2&accountId=" + accountId;
    assertThat(values(url + "&page=0", "content", "id"))
        .containsExactlyElementsOf(newestFirst.subList(0, 2));
    assertThat(values(url + "&page=1", "content", "id")).containsExactly(newestFirst.get(2));
  }

  @Test
  void pagedTransfersComeBackNewestFirstAcrossPages() throws Exception {
    UUID from = cashAccount();
    UUID to = account(UUID.randomUUID(), "Order Target", AccountType.SAVINGS).getId();
    List<UUID> entered = new ArrayList<>();
    for (int i = 0; i < 3; i++) {
      entered.add(
          transferRepository
              .save(
                  TransferMother.transfer()
                      .withDate(DAY)
                      .withFromAccountId(from)
                      .withToAccountId(to)
                      .build())
              .getId());
    }
    List<UUID> newestFirst = stampCreatedAt("transfers", entered).reversed();

    jdbc.update("UPDATE transfers SET description = 'edited' WHERE id = ?", entered.get(0));

    String url = "/api/transfers?size=2&accountId=" + from;
    assertThat(values(url + "&page=0", "content", "id"))
        .containsExactlyElementsOf(newestFirst.subList(0, 2));
    assertThat(values(url + "&page=1", "content", "id")).containsExactly(newestFirst.get(2));
  }

  @Test
  void spendByCategoryBreaksATieOnTheCategoryId() throws Exception {
    // A hash map keyed by these two ids iterates them the other way round.
    UUID lower = id(2);
    UUID higher = new UUID(0, 1L << 48);
    category(lower, "Order Low", CategoryType.EXPENSE);
    category(higher, "Order High", CategoryType.EXPENSE);
    UUID accountId = cashAccount();
    Transaction spent = transaction(higher, CategoryType.EXPENSE, accountId, null, null);
    transaction(lower, CategoryType.EXPENSE, accountId, null, null);
    flush();

    jdbc.update("UPDATE transactions SET description = 'edited' WHERE id = ?", spent.getId());

    assertThat(
            values(
                "/api/transactions/spend-by-category?month=" + YearMonth.from(DAY),
                "lines",
                "categoryId"))
        .containsSubsequence(lower, higher);
  }

  @Test
  void fiiPortfolioBreaksATickerTieOnTheProductId() throws Exception {
    InvestmentSubcategory fii =
        subcategoryRepository.findAll().stream()
            .filter(s -> s.getName().equals("REITs (FIIs)"))
            .findFirst()
            .orElseThrow();
    for (int n = 2; n >= 1; n--) {
      productRepository.save(
          InvestmentProduct.create(
              id(n),
              fii.getInvestmentCategoryId(),
              fii.getId(),
              "Order Fund " + n,
              null,
              "TIE11",
              null));
    }
    flush();

    jdbc.update("UPDATE investment_products SET additional_notes = 'edited' WHERE id = ?", id(1));
    jdbc.update("UPDATE investment_products SET additional_notes = 'edited' WHERE id = ?", id(2));
    jdbc.update("UPDATE investment_products SET additional_notes = 'again' WHERE id = ?", id(1));

    assertThat(values("/api/fii/portfolio?status=ALL", "rows", "productId"))
        .containsSubsequence(id(1), id(2));
  }

  @Test
  void goalSharesBreakATieOnTheGoalId() throws Exception {
    UUID productId = product(UUID.randomUUID(), "Order Shared", null);
    List<GoalAllocation> shares = new ArrayList<>();
    for (int n = 2; n >= 1; n--) {
      Goal goal = goalRepository.save(GoalMother.goal().withId(id(n)).withName("Same").build());
      shares.add(GoalAllocation.create(UUID.randomUUID(), goal.getId(), productId, bd("50.00")));
    }
    for (GoalAllocation share : shares) {
      allocationRepository.replaceForGoal(share.getGoalId(), List.of(share));
    }
    flush();

    jdbc.update("UPDATE goal_allocations SET last_modified_at = now() WHERE goal_id = ?", id(1));

    assertThat(ids("/api/investment-products/" + productId + "/goal-allocations", "goalId"))
        .containsExactly(id(1), id(2));
  }

  private static UUID id(int n) {
    return new UUID(0, n);
  }

  private void flush() {
    entityManager.flush();
  }

  /**
   * Stamps three rows, given in insertion order, so that their age order is neither that order nor
   * its reverse. Returns them oldest first.
   */
  private List<UUID> stampCreatedAt(String table, List<UUID> inserted) {
    entityManager.flush();
    List<UUID> oldestFirst = List.of(inserted.get(1), inserted.get(2), inserted.get(0));
    Instant start = Instant.parse("2026-03-10T12:00:00Z");
    for (int i = 0; i < oldestFirst.size(); i++) {
      jdbc.update(
          "UPDATE " + table + " SET created_at = ? WHERE id = ?",
          Timestamp.from(start.plusSeconds(i)),
          oldestFirst.get(i));
    }
    entityManager.clear();
    return oldestFirst;
  }

  private Account account(UUID accountId, String name, AccountType type) {
    boolean investment = type == AccountType.INVESTMENT;
    return accountRepository.save(
        Account.create(
            accountId,
            name,
            TestInstitutions.builtInId(institutionRepository),
            type,
            investment ? null : BigDecimal.ZERO,
            investment ? null : DAY));
  }

  private UUID cashAccount() {
    return account(UUID.randomUUID(), "Order Cash " + UUID.randomUUID(), AccountType.CHECKING)
        .getId();
  }

  private Category category(UUID categoryId, String name, CategoryType type) {
    return categoryRepository.save(Category.create(categoryId, name, type));
  }

  private RecurringTemplate template(UUID templateId, String description) {
    UUID categoryId =
        TestFixtures.category(
                categoryRepository, description + " " + templateId, CategoryType.EXPENSE)
            .getId();
    // Inactive: the pending read's catch-up then generates nothing.
    return templateRepository.save(
        RecurringTemplate.reconstitute(
            templateId, categoryId, cashAccount(), description, false, null));
  }

  private void pending(UUID pendingId, LocalDate dueDate) {
    RecurringTemplate template = template(UUID.randomUUID(), "Order Pending");
    RecurringTemplateVersion version =
        templateVersionRepository.save(
            RecurringTemplateVersion.create(
                UUID.randomUUID(), template.getId(), bd("10.00"), 5, YearMonth.from(DAY)));
    pendingRepository.save(
        PendingRecurringOccurrence.create(pendingId, template.getId(), version.getId(), dueDate));
  }

  private UUID product(UUID productId, String name, String ticker) {
    InvestmentSubcategory subcategory = subcategoryRepository.findAll().get(0);
    return productRepository
        .save(
            InvestmentProduct.create(
                productId,
                subcategory.getInvestmentCategoryId(),
                subcategory.getId(),
                name,
                null,
                ticker,
                null))
        .getId();
  }

  private InvestmentHolding holding(UUID holdingId, UUID productId, UUID accountId) {
    return holdingRepository.save(InvestmentHolding.create(holdingId, productId, accountId, null));
  }

  private UUID productOf(UUID holdingId) {
    return holdingRepository.findById(holdingId).orElseThrow().getProductId();
  }

  private Transaction transaction(
      UUID categoryId, CategoryType type, UUID accountId, FuelDetails fuel, UUID holdingId) {
    UUID paymentMethodId = TaxonomySeeder.paymentMethod(jdbc, "Order " + UUID.randomUUID()).getId();
    return transactionRepository.save(
        Transaction.create(
            UUID.randomUUID(),
            DAY,
            bd("10.00"),
            categoryId,
            type,
            accountId,
            paymentMethodId,
            null,
            "Order",
            null,
            fuel,
            holdingId));
  }

  /** The whole list is ordered by id as Postgres orders it, and holds {@code expected}. */
  private static void assertInIdOrder(List<UUID> ids, UUID... expected) {
    assertThat(ids).contains(expected);
    assertThat(ids).isSortedAccordingTo(Comparator.comparing(UUID::toString));
  }

  private List<UUID> ids(String url, String field) throws Exception {
    return values(url, null, field);
  }

  private List<UUID> values(String url, String arrayField, String field) throws Exception {
    String body =
        mockMvc
            .perform(get(url))
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString();
    JsonNode root = JsonSupport.MAPPER.readTree(body);
    List<UUID> values = new ArrayList<>();
    for (JsonNode node : arrayField == null ? root : root.get(arrayField)) {
      values.add(UUID.fromString(node.get(field).asText()));
    }
    return values;
  }
}
