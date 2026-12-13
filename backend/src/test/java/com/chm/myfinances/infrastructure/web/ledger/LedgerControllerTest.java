package com.chm.myfinances.infrastructure.web.ledger;

import static com.chm.myfinances.testsupport.web.ProblemMatchers.problemType;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.chm.myfinances.domain.account.Account;
import com.chm.myfinances.domain.account.AccountRepository;
import com.chm.myfinances.domain.account.AccountType;
import com.chm.myfinances.domain.category.CategoryRepository;
import com.chm.myfinances.domain.category.CategoryType;
import com.chm.myfinances.domain.institution.InstitutionRepository;
import com.chm.myfinances.domain.investmentcategory.InvestmentCategoryRepository;
import com.chm.myfinances.domain.investmentproduct.InvestmentProduct;
import com.chm.myfinances.domain.investmentproduct.InvestmentProductRepository;
import com.chm.myfinances.domain.recurringtemplate.RecurringTemplate;
import com.chm.myfinances.domain.recurringtemplate.RecurringTemplateRepository;
import com.chm.myfinances.domain.recurringtemplate.RecurringTemplateVersion;
import com.chm.myfinances.domain.recurringtemplate.RecurringTemplateVersionRepository;
import com.chm.myfinances.domain.shared.TextFieldConstraints;
import com.chm.myfinances.domain.transaction.Transaction;
import com.chm.myfinances.domain.transaction.TransactionRepository;
import com.chm.myfinances.domain.transfer.TradeConfirmationLine;
import com.chm.myfinances.domain.transfer.TradeSide;
import com.chm.myfinances.domain.transfer.Transfer;
import com.chm.myfinances.domain.transfer.TransferRepository;
import com.chm.myfinances.testsupport.MutableClock;
import com.chm.myfinances.testsupport.mothers.TaxonomySeeder;
import com.chm.myfinances.testsupport.mothers.TestFixtures;
import com.chm.myfinances.testsupport.mothers.TransactionMother;
import com.chm.myfinances.testsupport.mothers.TransferMother;
import com.chm.myfinances.testsupport.web.MockMvcSupport;
import com.chm.myfinances.testsupport.web.WebIntegrationTest;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import org.hamcrest.Matcher;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.web.context.WebApplicationContext;

/**
 * REST-layer integration test for {@link LedgerController} (F037), against a real Testcontainers
 * Postgres (ADR 0010), hand-built {@link MockMvc} ({@code docs/conventions/backend-testing.md}).
 * Every request is scoped by the test's own freshly created account so rows committed by other
 * tests never leak in.
 */
@WebIntegrationTest
class LedgerControllerTest {

  @Autowired private JdbcTemplate jdbcTemplate;
  @Autowired private EntityManager entityManager;

  private static final LocalDate DAY = LocalDate.of(2094, 5, 10);

  @Autowired private WebApplicationContext webApplicationContext;
  @Autowired private InstitutionRepository institutionRepository;
  @Autowired private AccountRepository accountRepository;
  @Autowired private CategoryRepository categoryRepository;
  @Autowired private TransactionRepository transactionRepository;
  @Autowired private TransferRepository transferRepository;
  @Autowired private RecurringTemplateRepository templateRepository;
  @Autowired private RecurringTemplateVersionRepository versionRepository;
  @Autowired private InvestmentProductRepository investmentProductRepository;
  @Autowired private InvestmentCategoryRepository investmentCategoryRepository;

  @Autowired private MutableClock testClock;

  private MockMvc mockMvc;

  private UUID checkingId;
  private UUID savingsId;
  private UUID expenseCategoryId;
  private UUID incomeCategoryId;
  private UUID paymentMethodId;

  @BeforeEach
  void setUp() {
    mockMvc = MockMvcSupport.build(webApplicationContext);
    checkingId = persistAccount("Checking Ledger Test", AccountType.CHECKING).getId();
    savingsId = persistAccount("Savings Ledger Test", AccountType.SAVINGS).getId();
    expenseCategoryId =
        TestFixtures.category(categoryRepository, "Groceries Ledger Test", CategoryType.EXPENSE)
            .getId();
    incomeCategoryId =
        TestFixtures.category(categoryRepository, "Salary Ledger Test", CategoryType.INCOME)
            .getId();
    paymentMethodId = TaxonomySeeder.paymentMethod(jdbcTemplate, "Debit Card Ledger Test").getId();
  }

  @AfterEach
  void resetClock() {
    testClock.reset();
  }

  private Account persistAccount(String name, AccountType type) {
    return TestFixtures.account(accountRepository, institutionRepository, name, type);
  }

  private Transaction saveExpense(String description, String amount, LocalDate date) {
    return transactionRepository.save(
        TransactionMother.expense()
            .withDate(date)
            .withAmount(new BigDecimal(amount))
            .withCategoryId(expenseCategoryId)
            .withAccountId(checkingId)
            .withPaymentMethodId(paymentMethodId)
            .withDescription(description)
            .build());
  }

  private Transaction saveIncome(String amount, LocalDate date) {
    return transactionRepository.save(
        TransactionMother.income()
            .withDate(date)
            .withAmount(new BigDecimal(amount))
            .withCategoryId(incomeCategoryId)
            .withAccountId(checkingId)
            .withPaymentMethodId(paymentMethodId)
            .build());
  }

  private Transfer saveTransfer(String description, String amount, LocalDate date) {
    return transferRepository.save(
        TransferMother.transfer()
            .withDate(date)
            .withFromAccountId(checkingId)
            .withToAccountId(savingsId)
            .withAmount(new BigDecimal(amount))
            .withDescription(description)
            .build());
  }

  private MockHttpServletRequestBuilder ledger() {
    return get("/api/ledger").param("accountId", checkingId.toString());
  }

  @Test
  void returnsEachRowTypeInterleavedNewestFirstWithTheSummary() throws Exception {
    Transaction expense = saveExpense("Supermarket", "50.00", DAY);
    Transaction income = saveIncome("1000.00", DAY.plusDays(1));
    Transfer transfer = saveTransfer("Move to savings", "200.00", DAY.minusDays(1));

    mockMvc
        .perform(ledger())
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.entries.length()").value(3))
        .andExpect(jsonPath("$.truncated").value(false))
        .andExpect(jsonPath("$.entries[0].id").value(income.getId().toString()))
        .andExpect(jsonPath("$.entries[0].type").value("INCOME"))
        .andExpect(jsonPath("$.entries[0].amount").value(1000.00))
        .andExpect(jsonPath("$.entries[0].categoryId").value(incomeCategoryId.toString()))
        .andExpect(jsonPath("$.entries[0].accountId").value(checkingId.toString()))
        .andExpect(jsonPath("$.entries[0].paymentMethodId").value(paymentMethodId.toString()))
        .andExpect(jsonPath("$.entries[0].fromAccountId").doesNotExist())
        .andExpect(jsonPath("$.entries[1].id").value(expense.getId().toString()))
        .andExpect(jsonPath("$.entries[1].type").value("EXPENSE"))
        .andExpect(jsonPath("$.entries[1].description").value("Supermarket"))
        .andExpect(jsonPath("$.entries[2].id").value(transfer.getId().toString()))
        .andExpect(jsonPath("$.entries[2].type").value("TRANSFER"))
        .andExpect(jsonPath("$.entries[2].amount").value(200.00))
        .andExpect(jsonPath("$.entries[2].fromAccountId").value(checkingId.toString()))
        .andExpect(jsonPath("$.entries[2].toAccountId").value(savingsId.toString()))
        .andExpect(jsonPath("$.entries[2].categoryId").doesNotExist())
        .andExpect(jsonPath("$.entries[2].paymentMethodId").doesNotExist())
        .andExpect(jsonPath("$.entries[2].tradeLines.length()").value(0))
        .andExpect(jsonPath("$.summary.income").value(1000.00))
        .andExpect(jsonPath("$.summary.expense").value(50.00))
        .andExpect(jsonPath("$.summary.net").value(950.00));
  }

  /**
   * F040: three rows of one day, a transaction then a transfer then a transaction, come back
   * newest-created first across both types, with an older day below them whatever its creation
   * time.
   */
  @Test
  void sameDayRowsComeBackNewestCreatedFirstAcrossBothTypes() throws Exception {
    Transaction first = saveExpense("First", "10.00", DAY);
    Transfer second = saveTransfer("Second", "20.00", DAY);
    Transaction third = saveIncome("30.00", DAY);
    Transaction olderDay = saveExpense("Older day", "40.00", DAY.minusDays(1));
    stampCreatedAt("transactions", first.getId(), "2094-05-10T08:00:00Z");
    stampCreatedAt("transfers", second.getId(), "2094-05-10T09:00:00Z");
    stampCreatedAt("transactions", third.getId(), "2094-05-10T10:00:00Z");
    stampCreatedAt("transactions", olderDay.getId(), "2094-05-10T23:00:00Z");
    // the managed entities still hold their in-memory timestamps: re-read the stamped rows
    entityManager.clear();

    mockMvc
        .perform(ledger())
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.entries.length()").value(4))
        .andExpect(jsonPath("$.entries[0].id").value(third.getId().toString()))
        .andExpect(jsonPath("$.entries[1].id").value(second.getId().toString()))
        .andExpect(jsonPath("$.entries[2].id").value(first.getId().toString()))
        .andExpect(jsonPath("$.entries[3].id").value(olderDay.getId().toString()));
  }

  /** A template of the checking account with one version, effective from {@code from}. */
  private RecurringTemplateVersion saveTemplate(
      String description, String amount, int dayOfMonth, YearMonth from) {
    RecurringTemplate template =
        templateRepository.save(
            RecurringTemplate.create(
                UUID.randomUUID(), expenseCategoryId, checkingId, description));
    return versionRepository.save(
        RecurringTemplateVersion.create(
            UUID.randomUUID(), template.getId(), new BigDecimal(amount), dayOfMonth, from));
  }

  private Transaction saveConfirmed(RecurringTemplateVersion version, LocalDate date) {
    return transactionRepository.save(
        TransactionMother.expense()
            .withDate(date)
            .withCategoryId(expenseCategoryId)
            .withAccountId(checkingId)
            .withPaymentMethodId(paymentMethodId)
            .withRecurringTemplateVersionId(version.getId())
            .withDescription("Rent")
            .build());
  }

  @Test
  void aConfirmedOccurrencesRowNamesItsTemplateAndAPlainRowHasNone() throws Exception {
    RecurringTemplateVersion version = saveTemplate("Rent", "900.00", 10, YearMonth.from(DAY));
    Transaction confirmed = saveConfirmed(version, DAY);
    Transaction plain = saveExpense("Supermarket", "50.00", DAY.minusDays(1));

    mockMvc
        .perform(ledger())
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.entries[0].id").value(confirmed.getId().toString()))
        .andExpect(
            jsonPath("$.entries[0].recurringTemplateId").value(version.getTemplateId().toString()))
        .andExpect(jsonPath("$.entries[1].id").value(plain.getId().toString()))
        .andExpect(jsonPath("$.entries[1].recurringTemplateId").value(nullValue()));
  }

  /** May 2030: one template confirmed, one pending and one upcoming on the 15th. */
  @Test
  void withTheRecurringFlagTheMonthsTemplateRowsComeInTheirOwnBlock() throws Exception {
    LocalDate today = LocalDate.of(2030, 5, 15);
    ZoneId zone = ZoneId.of("America/Sao_Paulo");
    testClock.set(today.atStartOfDay(zone).toInstant(), zone);
    YearMonth may = YearMonth.from(today);
    RecurringTemplateVersion rent = saveTemplate("Rent", "900.00", 10, may);
    RecurringTemplate rentTemplate =
        templateRepository.findById(rent.getTemplateId()).orElseThrow();
    rentTemplate.advanceLastGeneratedFor(may);
    templateRepository.save(rentTemplate);
    Transaction confirmed = saveConfirmed(rent, may.atDay(10));
    RecurringTemplateVersion water = saveTemplate("Water", "30.00", 5, may);
    RecurringTemplateVersion internet = saveTemplate("Internet", "100.00", 20, may);
    Transaction plain = saveExpense("Supermarket", "50.00", may.atDay(3));

    mockMvc
        .perform(month(may).param("recurring", "true"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.entries.length()").value(1))
        .andExpect(jsonPath("$.entries[0].id").value(plain.getId().toString()))
        .andExpect(jsonPath("$.summary.expense").value(92.50))
        .andExpect(jsonPath("$.recurring.confirmed.length()").value(1))
        .andExpect(jsonPath("$.recurring.confirmed[0].id").value(confirmed.getId().toString()))
        .andExpect(
            jsonPath("$.recurring.confirmed[0].recurringTemplateId")
                .value(rent.getTemplateId().toString()))
        .andExpect(jsonPath("$.recurring.pending.length()").value(1))
        .andExpect(jsonPath("$.recurring.pending[0].occurrenceId").isNotEmpty())
        .andExpect(
            jsonPath("$.recurring.pending[0].templateId").value(water.getTemplateId().toString()))
        .andExpect(jsonPath("$.recurring.pending[0].dueDate").value("2030-05-05"))
        .andExpect(jsonPath("$.recurring.pending[0].amount").value(30.00))
        .andExpect(jsonPath("$.recurring.pending[0].description").value("Water"))
        .andExpect(
            jsonPath("$.recurring.pending[0].categoryId").value(expenseCategoryId.toString()))
        .andExpect(jsonPath("$.recurring.pending[0].accountId").value(checkingId.toString()))
        .andExpect(jsonPath("$.recurring.upcoming.length()").value(1))
        .andExpect(
            jsonPath("$.recurring.upcoming[0].templateId")
                .value(internet.getTemplateId().toString()))
        .andExpect(jsonPath("$.recurring.upcoming[0].dueDate").value("2030-05-20"))
        .andExpect(jsonPath("$.recurring.upcoming[0].amount").value(100.00))
        .andExpect(jsonPath("$.recurring.upcoming[0].description").value("Internet"))
        .andExpect(jsonPath("$.recurring.totals.confirmed").value(-42.50))
        .andExpect(jsonPath("$.recurring.totals.toGo").value(-130.00));

    mockMvc
        .perform(month(may))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.entries.length()").value(2))
        .andExpect(jsonPath("$.recurring").value(nullValue()));
  }

  private MockHttpServletRequestBuilder month(YearMonth month) {
    return ledger()
        .param("dateFrom", month.atDay(1).toString())
        .param("dateTo", month.atEndOfMonth().toString());
  }

  @Test
  void theRecurringFlagWithoutOneWholeMonthIs400() throws Exception {
    for (String[] range :
        new String[][] {
          {null, null},
          {"2030-05-01", null},
          {null, "2030-05-31"},
          {"2030-05-02", "2030-05-31"},
          {"2030-05-01", "2030-05-30"},
          {"2030-05-01", "2030-06-30"}
        }) {
      MockHttpServletRequestBuilder request = ledger().param("recurring", "true");
      if (range[0] != null) {
        request.param("dateFrom", range[0]);
      }
      if (range[1] != null) {
        request.param("dateTo", range[1]);
      }
      mockMvc
          .perform(request)
          .andExpect(status().isBadRequest())
          .andExpect(problemType("ledger-recurring-scope"))
          .andExpect(jsonPath("$.detail").doesNotExist());
    }
  }

  private void stampCreatedAt(String table, UUID id, String createdAt) {
    entityManager.flush();
    jdbcTemplate.update(
        "update " + table + " set created_at = ?::timestamptz where id = ?", createdAt, id);
  }

  @Test
  void aTradeConfirmationCarriesItsTradeLines() throws Exception {
    Account broker = persistAccount("Broker Ledger Test", AccountType.INVESTMENT);
    InvestmentProduct product =
        investmentProductRepository.save(
            InvestmentProduct.create(
                UUID.randomUUID(),
                // any seeded investment category will do; the API only echoes the product id
                investmentCategoryRepository.findAll().get(0).getId(),
                null,
                "Product Ledger Test",
                null));
    Transfer trade =
        transferRepository.save(
            TransferMother.transfer()
                .withDate(DAY)
                .withTradeConfirmation(
                    checkingId,
                    broker.getId(),
                    BigDecimal.ZERO,
                    new TradeConfirmationLine(
                        product.getId(),
                        TradeSide.BUY,
                        new BigDecimal("10"),
                        new BigDecimal("5.00"),
                        null,
                        false))
                .build());

    mockMvc
        .perform(get("/api/ledger").param("accountId", broker.getId().toString()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.entries.length()").value(1))
        .andExpect(jsonPath("$.entries[0].id").value(trade.getId().toString()))
        .andExpect(jsonPath("$.entries[0].type").value("TRANSFER"))
        .andExpect(jsonPath("$.entries[0].tradeLines.length()").value(1))
        .andExpect(jsonPath("$.entries[0].tradeLines[0].side").value("BUY"))
        .andExpect(
            jsonPath("$.entries[0].tradeLines[0].productId").value(product.getId().toString()));
  }

  @Test
  void typeFilterAndDateRangeNarrowTheEntries() throws Exception {
    saveExpense("Inside", "10.00", DAY);
    saveExpense("Outside", "99.00", DAY.plusMonths(2));
    saveIncome("500.00", DAY);
    saveTransfer("A transfer", "5.00", DAY);

    mockMvc
        .perform(
            ledger()
                .param("type", "EXPENSE")
                .param("dateFrom", DAY.withDayOfMonth(1).toString())
                .param("dateTo", DAY.withDayOfMonth(28).toString()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.entries.length()").value(1))
        .andExpect(jsonPath("$.entries[0].description").value("Inside"))
        .andExpect(jsonPath("$.summary.expense").value(10.00))
        .andExpect(jsonPath("$.summary.income").value(0));

    mockMvc
        .perform(ledger().param("type", "TRANSFER"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.entries.length()").value(1))
        .andExpect(jsonPath("$.entries[0].type").value("TRANSFER"));
  }

  @Test
  void aCategoryFilterExcludesTransfersAndTransferTypeWithACategoryIsEmptyNot400()
      throws Exception {
    saveExpense("Groceries", "10.00", DAY);
    saveTransfer("A transfer", "5.00", DAY);

    mockMvc
        .perform(ledger().param("categoryId", expenseCategoryId.toString()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.entries.length()").value(1))
        .andExpect(jsonPath("$.entries[0].type").value("EXPENSE"));

    mockMvc
        .perform(
            ledger().param("type", "TRANSFER").param("categoryId", expenseCategoryId.toString()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.entries.length()").value(0))
        .andExpect(jsonPath("$.truncated").value(false));
  }

  @Test
  void anAccountFilterMatchesEitherSideOfATransfer() throws Exception {
    saveTransfer("A transfer", "5.00", DAY);

    mockMvc
        .perform(get("/api/ledger").param("accountId", savingsId.toString()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.entries.length()").value(1));
  }

  @Test
  void aBadDateEnumOrUuidIs400() throws Exception {
    List<String[]> badParams =
        List.of(
            new String[] {"dateFrom", "not-a-date"},
            new String[] {"dateTo", "2026-13-45"},
            new String[] {"type", "BOGUS"},
            new String[] {"accountId", "not-a-uuid"},
            new String[] {"categoryId", "nope"},
            new String[] {"paymentMethodId", "nope"});
    for (String[] param : badParams) {
      mockMvc
          .perform(get("/api/ledger").param(param[0], param[1]))
          .andExpect(status().isBadRequest())
          .andExpect(problemType("method-argument-type-mismatch"));
    }
  }

  @Test
  void twoAccountIdsReturnRowsFromBothAndNoneFromAThirdWithTransfersOnEitherSide()
      throws Exception {
    UUID thirdId = persistAccount("Third Ledger Test", AccountType.CHECKING).getId();
    UUID fourthId = persistAccount("Fourth Ledger Test", AccountType.CHECKING).getId();
    Transaction onChecking = saveExpense("On checking", "10.00", DAY);
    Transaction onSavings = saveExpenseOn(savingsId, expenseCategoryId, paymentMethodId);
    saveExpenseOn(thirdId, expenseCategoryId, paymentMethodId);
    Transfer intoSet = saveTransferBetween(thirdId, checkingId);
    Transfer outOfSet = saveTransferBetween(savingsId, thirdId);
    saveTransferBetween(thirdId, fourthId);

    mockMvc
        .perform(get("/api/ledger").param("accountId", checkingId.toString(), savingsId.toString()))
        .andExpect(status().isOk())
        .andExpect(
            jsonPath("$.entries[*].id")
                .value(idsInAnyOrder(onChecking, onSavings, intoSet, outOfSet)))
        .andExpect(jsonPath("$.summary.expense").value(20.00));
  }

  @Test
  void twoCategoryIdsReturnRowsOfBothAndNoneOfAThirdAndNoTransfers() throws Exception {
    UUID thirdCategoryId =
        TestFixtures.category(categoryRepository, "Rent Ledger Test", CategoryType.EXPENSE).getId();
    Transaction expense = saveExpense("Supermarket", "10.00", DAY);
    Transaction income = saveIncome("500.00", DAY);
    saveExpenseOn(checkingId, thirdCategoryId, paymentMethodId);
    saveTransfer("A transfer", "5.00", DAY);

    mockMvc
        .perform(
            ledger().param("categoryId", expenseCategoryId.toString(), incomeCategoryId.toString()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.entries[*].id").value(idsInAnyOrder(expense, income)))
        .andExpect(jsonPath("$.summary.income").value(500.00))
        .andExpect(jsonPath("$.summary.expense").value(10.00));
  }

  @Test
  void twoPaymentMethodIdsReturnRowsOfBothAndNoneOfAThirdAndNoTransfers() throws Exception {
    UUID pixId = TaxonomySeeder.paymentMethod(jdbcTemplate, "Pix Ledger Test").getId();
    UUID cashId = TaxonomySeeder.paymentMethod(jdbcTemplate, "Cash Ledger Test").getId();
    Transaction debit = saveExpense("Debit", "10.00", DAY);
    Transaction pix = saveExpenseOn(checkingId, expenseCategoryId, pixId);
    saveExpenseOn(checkingId, expenseCategoryId, cashId);
    saveTransfer("A transfer", "5.00", DAY);

    mockMvc
        .perform(ledger().param("paymentMethodId", paymentMethodId.toString(), pixId.toString()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.entries[*].id").value(idsInAnyOrder(debit, pix)));
  }

  @Test
  void noIdOrOnlyBlankIdsMeanUnfiltered() throws Exception {
    Transaction expense = saveExpense("One", "1.00", DAY);
    Transaction other = saveExpenseOn(savingsId, expenseCategoryId, paymentMethodId);
    Transfer transfer = saveTransfer("A transfer", "5.00", DAY);

    for (MockHttpServletRequestBuilder request :
        List.of(
            get("/api/ledger"),
            get("/api/ledger")
                .param("accountId", "")
                .param("categoryId", "")
                .param("paymentMethodId", ""))) {
      mockMvc
          .perform(request.param("dateFrom", DAY.toString()).param("dateTo", DAY.toString()))
          .andExpect(status().isOk())
          .andExpect(jsonPath("$.entries[*].id").value(idsInAnyOrder(expense, other, transfer)));
    }
  }

  @Test
  void aBlankValueBesideARealIdIsIgnored() throws Exception {
    Transaction expense = saveExpense("One", "1.00", DAY);
    saveExpenseOn(savingsId, expenseCategoryId, paymentMethodId);

    mockMvc
        .perform(get("/api/ledger").param("accountId", checkingId.toString(), ""))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.entries[*].id").value(idsInAnyOrder(expense)));
  }

  @Test
  void anUnparsableIdAmongSeveralIs400() throws Exception {
    for (String name : List.of("accountId", "categoryId", "paymentMethodId")) {
      mockMvc
          .perform(get("/api/ledger").param(name, checkingId.toString(), "nope"))
          .andExpect(status().isBadRequest())
          .andExpect(problemType("method-argument-type-mismatch"));
    }
  }

  private Transaction saveExpenseOn(UUID accountId, UUID categoryId, UUID methodId) {
    return transactionRepository.save(
        TransactionMother.expense()
            .withDate(DAY)
            .withAmount(new BigDecimal("10.00"))
            .withCategoryId(categoryId)
            .withAccountId(accountId)
            .withPaymentMethodId(methodId)
            .build());
  }

  private Transfer saveTransferBetween(UUID fromAccountId, UUID toAccountId) {
    return transferRepository.save(
        TransferMother.transfer()
            .withDate(DAY)
            .withFromAccountId(fromAccountId)
            .withToAccountId(toAccountId)
            .build());
  }

  private static Matcher<Iterable<? extends String>> idsInAnyOrder(Object... rows) {
    return containsInAnyOrder(
        Arrays.stream(rows)
            .map(
                row ->
                    row instanceof Transaction transaction
                        ? transaction.getId().toString()
                        : ((Transfer) row).getId().toString())
            .toArray(String[]::new));
  }

  @Test
  void qSearchesBothSidesIgnoringCaseAndAccentsAndTheSummaryFollows() throws Exception {
    saveExpense("Café da manhã", "12.00", DAY);
    saveExpense("Aluguel", "900.00", DAY);
    Transfer transfer = saveTransfer("Fatura do cafe", "40.00", DAY);

    mockMvc
        .perform(ledger().param("q", "  CAFÉ "))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.entries.length()").value(2))
        .andExpect(jsonPath("$.entries[?(@.id == '" + transfer.getId() + "')]").exists())
        .andExpect(jsonPath("$.summary.expense").value(12.00));
  }

  @Test
  void aBlankQIsIgnored() throws Exception {
    saveExpense("One", "1.00", DAY);
    saveExpense("Two", "1.00", DAY);

    mockMvc
        .perform(ledger().param("q", "   "))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.entries.length()").value(2));
  }

  /**
   * F037 open question, confirmed: a {@code @Size} violation directly on the {@code q} parameter
   * surfaces as {@code HandlerMethodValidationException}, which the single advice maps to a 400
   * with that exact kebab-cased slug (the frontend maps the same slug).
   */
  @Test
  void aQLongerThanTheLimitIs400WithTheHandlerMethodValidationType() throws Exception {
    mockMvc
        .perform(ledger().param("q", "a".repeat(TextFieldConstraints.MAX_SEARCH_TEXT_LENGTH + 1)))
        .andExpect(status().isBadRequest())
        .andExpect(problemType("handler-method-validation"))
        .andExpect(jsonPath("$.detail").doesNotExist());

    mockMvc
        .perform(ledger().param("q", "a".repeat(TextFieldConstraints.MAX_SEARCH_TEXT_LENGTH)))
        .andExpect(status().isOk());
  }

  @Test
  void dayTotalsCoverEachShownDateWithATransactionNewestFirst() throws Exception {
    saveExpense("Supermarket", "50.00", DAY);
    saveIncome("1000.00", DAY);
    saveTransfer("Only a transfer that day", "200.00", DAY.minusDays(1));
    saveExpense("Bakery", "10.00", DAY.minusDays(2));

    mockMvc
        .perform(ledger())
        .andExpect(jsonPath("$.dayTotals.length()").value(2))
        .andExpect(jsonPath("$.dayTotals[0].date").value(DAY.toString()))
        .andExpect(jsonPath("$.dayTotals[0].income").value(1000.00))
        .andExpect(jsonPath("$.dayTotals[0].expense").value(50.00))
        .andExpect(jsonPath("$.dayTotals[0].net").value(950.00))
        .andExpect(jsonPath("$.dayTotals[1].date").value(DAY.minusDays(2).toString()))
        .andExpect(jsonPath("$.dayTotals[1].net").value(-10.00));
  }

  @Test
  void theSummaryEndpointTakesTheLedgersFiltersAndReturnsTheSameFigures() throws Exception {
    saveExpense("Supermarket", "50.00", DAY);
    saveExpense("Bakery", "10.00", DAY.plusMonths(1));
    saveIncome("1000.00", DAY);

    mockMvc
        .perform(
            get("/api/ledger/summary")
                .param("accountId", checkingId.toString())
                .param("dateFrom", DAY.toString())
                .param("dateTo", DAY.toString()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.income").value(1000.00))
        .andExpect(jsonPath("$.expense").value(50.00))
        .andExpect(jsonPath("$.net").value(950.00));
    mockMvc
        .perform(
            get("/api/ledger/summary")
                .param("accountId", checkingId.toString())
                .param("type", "EXPENSE")
                .param("categoryId", expenseCategoryId.toString())
                .param("paymentMethodId", paymentMethodId.toString())
                .param("q", "bakery"))
        .andExpect(jsonPath("$.income").value(0.00))
        .andExpect(jsonPath("$.expense").value(10.00));
  }

  @Test
  void theSummaryEndpointRejectsWhatTheLedgerRejects() throws Exception {
    for (String name : List.of("dateFrom", "type", "accountId", "categoryId", "paymentMethodId")) {
      mockMvc
          .perform(get("/api/ledger/summary").param(name, "bogus"))
          .andExpect(status().isBadRequest())
          .andExpect(problemType("method-argument-type-mismatch"));
    }
    mockMvc
        .perform(
            get("/api/ledger/summary")
                .param("q", "a".repeat(TextFieldConstraints.MAX_SEARCH_TEXT_LENGTH + 1)))
        .andExpect(status().isBadRequest())
        .andExpect(problemType("handler-method-validation"));
  }

  @Test
  void anUnauthenticatedRequestIs401() throws Exception {
    MockMvc loggedOut = MockMvcSupport.buildUnauthenticated(webApplicationContext);

    loggedOut
        .perform(get("/api/ledger"))
        .andExpect(status().isUnauthorized())
        .andExpect(problemType("unauthenticated"));
  }
}
