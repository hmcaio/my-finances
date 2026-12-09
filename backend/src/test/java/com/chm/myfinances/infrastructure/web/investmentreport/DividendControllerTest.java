package com.chm.myfinances.infrastructure.web.investmentreport;

import static com.chm.myfinances.testsupport.web.ProblemMatchers.problemType;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.chm.myfinances.domain.account.Account;
import com.chm.myfinances.domain.account.AccountRepository;
import com.chm.myfinances.domain.account.AccountType;
import com.chm.myfinances.domain.category.Category;
import com.chm.myfinances.domain.category.CategoryRepository;
import com.chm.myfinances.domain.institution.InstitutionRepository;
import com.chm.myfinances.domain.investmentholding.InvestmentHolding;
import com.chm.myfinances.domain.investmentholding.InvestmentHoldingRepository;
import com.chm.myfinances.domain.investmentproduct.InvestmentProduct;
import com.chm.myfinances.domain.investmentproduct.InvestmentProductRepository;
import com.chm.myfinances.domain.paymentmethod.PaymentMethod;
import com.chm.myfinances.testsupport.mothers.TaxonomySeeder;
import com.chm.myfinances.testsupport.mothers.TestFixtures;
import com.chm.myfinances.testsupport.web.JsonSupport;
import com.chm.myfinances.testsupport.web.MockMvcSupport;
import com.chm.myfinances.testsupport.web.WebIntegrationTest;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.web.context.WebApplicationContext;

/**
 * REST-layer integration test for {@link DividendController}, against a real Testcontainers
 * Postgres (ADR 0010), hand-built {@link MockMvc} (F026 spec). Registers a dividend through the
 * real {@code POST /api/transactions} endpoint (the dedicated "Register Dividend" form is a
 * frontend-only concept, F026 spec), then checks it shows up here grouped by ticker/month.
 */
@WebIntegrationTest
class DividendControllerTest {

  @Autowired private JdbcTemplate jdbcTemplate;

  @Autowired private WebApplicationContext webApplicationContext;
  @Autowired private CategoryRepository categoryRepository;
  @Autowired private AccountRepository accountRepository;
  @Autowired private InstitutionRepository institutionRepository;
  @Autowired private InvestmentProductRepository productRepository;
  @Autowired private InvestmentHoldingRepository holdingRepository;

  private final ObjectMapper objectMapper = JsonSupport.MAPPER;

  private MockMvc mockMvc;

  @BeforeEach
  void setUp() {
    mockMvc = MockMvcSupport.build(webApplicationContext);
  }

  private UUID dividendCategoryId() {
    return categoryRepository.findAll().stream()
        .filter(Category::isDividendCategory)
        .map(Category::getId)
        .findFirst()
        .orElseThrow();
  }

  private UUID registerDividend(UUID holdingId, String amount, String date) throws Exception {
    Account account =
        TestFixtures.account(
            accountRepository,
            institutionRepository,
            "Dividend Controller Test " + UUID.randomUUID(),
            AccountType.CHECKING);
    PaymentMethod paymentMethod =
        TaxonomySeeder.paymentMethod(jdbcTemplate, "Dividend Controller Test " + UUID.randomUUID());
    Map<String, Object> body =
        Map.of(
            "date", date,
            "amount", amount,
            "categoryId", dividendCategoryId().toString(),
            "accountId", account.getId().toString(),
            "paymentMethodId", paymentMethod.getId().toString(),
            "description", "Dividend",
            "investmentHoldingId", holdingId.toString());
    var result =
        mockMvc
            .perform(
                post("/api/transactions")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(objectMapper.writeValueAsString(body)))
            .andExpect(status().isCreated())
            .andReturn();
    return UUID.fromString(JsonSupport.idOf(result));
  }

  private UUID fiiHolding(String ticker) {
    UUID categoryId =
        TaxonomySeeder.investmentCategory(
                jdbcTemplate, "Variable Income Dividend Test " + UUID.randomUUID())
            .getId();
    InvestmentProduct product =
        productRepository.save(
            InvestmentProduct.create(
                UUID.randomUUID(),
                categoryId,
                null,
                ticker + " Fund Dividend Test",
                null,
                ticker,
                null));
    Account broker =
        TestFixtures.account(
            accountRepository,
            institutionRepository,
            ticker + " Broker Dividend Test",
            AccountType.INVESTMENT);
    return holdingRepository
        .save(InvestmentHolding.create(UUID.randomUUID(), product.getId(), broker.getId(), null))
        .getId();
  }

  @Test
  void dividendsListsRegisteredDividends() throws Exception {
    UUID holdingId = fiiHolding("KNRI11");
    registerDividend(holdingId, "50.00", "2026-01-15");

    mockMvc
        .perform(get("/api/fii/dividends"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[?(@.ticker=='KNRI11')]").exists());
  }

  @Test
  void twoProductIdsReturnTheDividendsOfBothAndNoneOfAThird() throws Exception {
    UUID knri = fiiHolding("KNRI11");
    UUID hglg = fiiHolding("HGLG11");
    UUID xplg = fiiHolding("XPLG11");
    UUID first = registerDividend(knri, "50.00", "2093-01-15");
    UUID second = registerDividend(hglg, "30.00", "2093-01-16");
    registerDividend(xplg, "20.00", "2093-01-17");

    mockMvc
        .perform(
            get("/api/fii/dividends")
                .param("productId", productOf(knri), productOf(hglg))
                .param("from", "2093-01-01")
                .param("to", "2093-01-31"))
        .andExpect(status().isOk())
        .andExpect(
            jsonPath("$[*].transactionId")
                .value(containsInAnyOrder(first.toString(), second.toString())));
  }

  @Test
  void noProductIdOrOnlyABlankOneMeansUnfiltered() throws Exception {
    UUID first = registerDividend(fiiHolding("KNRI11"), "50.00", "2092-01-15");
    UUID second = registerDividend(fiiHolding("HGLG11"), "30.00", "2092-01-16");

    for (MockHttpServletRequestBuilder request :
        List.of(get("/api/fii/dividends"), get("/api/fii/dividends").param("productId", ""))) {
      mockMvc
          .perform(request.param("from", "2092-01-01").param("to", "2092-01-31"))
          .andExpect(status().isOk())
          .andExpect(
              jsonPath("$[*].transactionId")
                  .value(containsInAnyOrder(first.toString(), second.toString())));
    }
  }

  private String productOf(UUID holdingId) {
    return holdingRepository.findById(holdingId).orElseThrow().getProductId().toString();
  }

  @Test
  void totalsByTickerReturns200() throws Exception {
    mockMvc
        .perform(get("/api/fii/dividends/totals").param("groupBy", "TICKER"))
        .andExpect(status().isOk());
  }

  @Test
  void totalsByMonthReturns200() throws Exception {
    mockMvc
        .perform(get("/api/fii/dividends/totals").param("groupBy", "MONTH"))
        .andExpect(status().isOk());
  }

  @Test
  void aDividendCategoryTransactionWithoutAHoldingIdIsRejectedWith400() throws Exception {
    Account account =
        TestFixtures.account(
            accountRepository,
            institutionRepository,
            "No Holding Dividend Test",
            AccountType.CHECKING);
    PaymentMethod paymentMethod =
        TaxonomySeeder.paymentMethod(jdbcTemplate, "No Holding Dividend Test");
    Map<String, Object> body =
        Map.of(
            "date",
            "2026-01-15",
            "amount",
            "50.00",
            "categoryId",
            dividendCategoryId().toString(),
            "accountId",
            account.getId().toString(),
            "paymentMethodId",
            paymentMethod.getId().toString(),
            "description",
            "Dividend");

    mockMvc
        .perform(
            post("/api/transactions")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(body)))
        .andExpect(status().isBadRequest())
        .andExpect(problemType("investment-holding-category-mismatch"));
  }
}
