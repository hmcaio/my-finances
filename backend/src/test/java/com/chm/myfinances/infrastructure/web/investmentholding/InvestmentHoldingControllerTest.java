package com.chm.myfinances.infrastructure.web.investmentholding;

import static com.chm.myfinances.testsupport.web.ProblemMatchers.problemType;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.chm.myfinances.domain.account.AccountRepository;
import com.chm.myfinances.domain.account.AccountType;
import com.chm.myfinances.domain.institution.InstitutionRepository;
import com.chm.myfinances.domain.investmentproduct.InvestmentProduct;
import com.chm.myfinances.domain.investmentproduct.InvestmentProductRepository;
import com.chm.myfinances.domain.shared.TextFieldConstraints;
import com.chm.myfinances.testsupport.mothers.TaxonomySeeder;
import com.chm.myfinances.testsupport.mothers.TestFixtures;
import com.chm.myfinances.testsupport.web.JsonSupport;
import com.chm.myfinances.testsupport.web.MockMvcSupport;
import com.chm.myfinances.testsupport.web.WebIntegrationTest;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.web.context.WebApplicationContext;

/**
 * REST-layer integration test for {@link InvestmentHoldingController}'s create, edit and list
 * (F022, ADR 0020), against a real Testcontainers Postgres (ADR 0010). The rules are {@code
 * InvestmentHoldingServiceTest}'s; this adds what only the HTTP layer shows: the statuses, the DTO
 * {@code 400}s, the response shape, the list filter rule and one case per rejection exception class
 * (problem {@code type}). Close, delete and the snapshots under a holding are covered by {@code
 * InvestmentSnapshotControllerTest}.
 */
@WebIntegrationTest
class InvestmentHoldingControllerTest {

  private static final String URL = "/api/investment-holdings";

  @Autowired private WebApplicationContext webApplicationContext;
  @Autowired private JdbcTemplate jdbcTemplate;
  @Autowired private AccountRepository accountRepository;
  @Autowired private InstitutionRepository institutionRepository;
  @Autowired private InvestmentProductRepository productRepository;

  private MockMvc mockMvc;
  private UUID brokerId;
  private UUID productId;

  @BeforeEach
  void setUp() {
    mockMvc = MockMvcSupport.build(webApplicationContext);
    brokerId =
        TestFixtures.account(
                accountRepository,
                institutionRepository,
                "Broker Holding Web Test",
                AccountType.INVESTMENT)
            .getId();
    UUID categoryId =
        TaxonomySeeder.investmentCategory(jdbcTemplate, "Category Holding Web Test").getId();
    productId =
        productRepository
            .save(
                InvestmentProduct.create(
                    UUID.randomUUID(), categoryId, null, "Product Holding Web Test", null))
            .getId();
  }

  private static Map<String, Object> body(UUID product, UUID account, String notes) {
    Map<String, Object> body = new HashMap<>();
    body.put("productId", product);
    body.put("accountId", account);
    body.put("additionalNotes", notes);
    return body;
  }

  private ResultActions create(Map<String, Object> body) throws Exception {
    return mockMvc.perform(
        post(URL).contentType(MediaType.APPLICATION_JSON).content(JsonSupport.toJson(body)));
  }

  private String createdId() throws Exception {
    return JsonSupport.idOf(
        create(body(productId, brokerId, null)).andExpect(status().isCreated()).andReturn());
  }

  @Test
  void createReturns201WithTheHolding() throws Exception {
    create(body(productId, brokerId, "Custody at the broker"))
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.id").exists())
        .andExpect(jsonPath("$.productId").value(productId.toString()))
        .andExpect(jsonPath("$.accountId").value(brokerId.toString()))
        .andExpect(jsonPath("$.closed").value(false))
        .andExpect(jsonPath("$.closedDate").doesNotExist())
        .andExpect(jsonPath("$.additionalNotes").value("Custody at the broker"))
        .andExpect(jsonPath("$.hasHistory").value(false))
        .andExpect(jsonPath("$.latestSnapshot").doesNotExist());
  }

  @Test
  void createRejectsAMissingProductIdWith400() throws Exception {
    create(body(null, brokerId, null))
        .andExpect(status().isBadRequest())
        .andExpect(problemType("method-argument-not-valid"))
        .andExpect(jsonPath("$.errors[0].field").value("productId"))
        .andExpect(jsonPath("$.errors[0].code").value("not-null"));
  }

  @Test
  void createRejectsNotesOverTheLimitWith400() throws Exception {
    create(
            body(
                productId,
                brokerId,
                "n".repeat(TextFieldConstraints.MAX_ADDITIONAL_NOTES_LENGTH + 1)))
        .andExpect(status().isBadRequest())
        .andExpect(problemType("method-argument-not-valid"))
        .andExpect(jsonPath("$.errors[0].field").value("additionalNotes"))
        .andExpect(jsonPath("$.errors[0].code").value("size"));
  }

  @Test
  void createRejectsAnUnknownProductWith404() throws Exception {
    create(body(UUID.randomUUID(), brokerId, null))
        .andExpect(status().isNotFound())
        .andExpect(problemType("investment-product-not-found"));
  }

  @Test
  void createRejectsAnUnknownAccountWith404() throws Exception {
    create(body(productId, UUID.randomUUID(), null))
        .andExpect(status().isNotFound())
        .andExpect(problemType("account-not-found"));
  }

  @Test
  void createRejectsANonInvestmentAccountWith409() throws Exception {
    UUID checkingId =
        TestFixtures.checkingAccount(accountRepository, institutionRepository, "Cash Holding Web")
            .getId();

    create(body(productId, checkingId, null))
        .andExpect(status().isConflict())
        .andExpect(problemType("investment-account-required"));
  }

  @Test
  void createRejectsASecondHoldingOfTheProductInTheSameAccountWith409() throws Exception {
    createdId();

    create(body(productId, brokerId, null))
        .andExpect(status().isConflict())
        .andExpect(problemType("investment-holding-already-exists"));
  }

  @Test
  void editReplacesTheNotes() throws Exception {
    String id = createdId();

    mockMvc
        .perform(
            patch(URL + "/" + id)
                .contentType(MediaType.APPLICATION_JSON)
                .content(JsonSupport.toJson(Map.of("additionalNotes", "Moved to custody"))))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.id").value(id))
        .andExpect(jsonPath("$.additionalNotes").value("Moved to custody"));
  }

  @Test
  void editRejectsNotesOverTheLimitWith400() throws Exception {
    String id = createdId();

    mockMvc
        .perform(
            patch(URL + "/" + id)
                .contentType(MediaType.APPLICATION_JSON)
                .content(
                    JsonSupport.toJson(
                        Map.of(
                            "additionalNotes",
                            "n".repeat(TextFieldConstraints.MAX_ADDITIONAL_NOTES_LENGTH + 1)))))
        .andExpect(status().isBadRequest())
        .andExpect(problemType("method-argument-not-valid"))
        .andExpect(jsonPath("$.errors[0].field").value("additionalNotes"))
        .andExpect(jsonPath("$.errors[0].code").value("size"));
  }

  @Test
  void listByProductOrByAccountReturnsTheHolding() throws Exception {
    String id = createdId();

    mockMvc
        .perform(get(URL).param("productId", productId.toString()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.length()").value(1))
        .andExpect(jsonPath("$[0].id").value(id));
    mockMvc
        .perform(get(URL).param("accountId", brokerId.toString()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.length()").value(1))
        .andExpect(jsonPath("$[0].id").value(id));
  }

  @Test
  void listRejectsNeitherOrBothFiltersWith400() throws Exception {
    mockMvc
        .perform(get(URL))
        .andExpect(status().isBadRequest())
        .andExpect(problemType("investment-holding-filter-required"));
    mockMvc
        .perform(
            get(URL)
                .param("productId", productId.toString())
                .param("accountId", brokerId.toString()))
        .andExpect(status().isBadRequest())
        .andExpect(problemType("investment-holding-filter-required"));
  }
}
