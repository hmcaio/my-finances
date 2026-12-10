package com.chm.myfinances.application.auditlog;

import static org.assertj.core.api.Assertions.assertThat;

import com.chm.myfinances.application.investmentsnapshot.HoldingAuditLabels;
import com.chm.myfinances.domain.account.Account;
import com.chm.myfinances.domain.allocationplan.AllocationPlanEntry;
import com.chm.myfinances.domain.allocationplan.AllocationPlanVersion;
import com.chm.myfinances.domain.category.Category;
import com.chm.myfinances.domain.category.CategoryType;
import com.chm.myfinances.domain.goal.GoalAllocation;
import com.chm.myfinances.domain.institution.Institution;
import com.chm.myfinances.domain.investmentcategory.InvestmentCategory;
import com.chm.myfinances.domain.investmentholding.InvestmentHolding;
import com.chm.myfinances.domain.investmentproduct.InvestmentProduct;
import com.chm.myfinances.domain.investmentsegment.InvestmentSegment;
import com.chm.myfinances.domain.investmentsubcategory.InvestmentSubcategory;
import com.chm.myfinances.domain.paymentmethod.PaymentMethod;
import com.chm.myfinances.domain.recurringtemplate.RecurringTemplate;
import com.chm.myfinances.domain.recurringtemplate.RecurringTemplateVersion;
import com.chm.myfinances.domain.transfer.TradeConfirmation;
import com.chm.myfinances.domain.transfer.TradeConfirmationLine;
import com.chm.myfinances.domain.transfer.TradeSide;
import com.chm.myfinances.domain.transfer.Transfer;
import com.chm.myfinances.domain.vehicle.Vehicle;
import com.chm.myfinances.testsupport.fakes.FakeAccountRepository;
import com.chm.myfinances.testsupport.fakes.FakeAuditLog;
import com.chm.myfinances.testsupport.fakes.FakeCategoryRepository;
import com.chm.myfinances.testsupport.fakes.FakeInstitutionRepository;
import com.chm.myfinances.testsupport.fakes.FakeInvestmentCategoryRepository;
import com.chm.myfinances.testsupport.fakes.FakeInvestmentHoldingRepository;
import com.chm.myfinances.testsupport.fakes.FakeInvestmentProductRepository;
import com.chm.myfinances.testsupport.fakes.FakeInvestmentSegmentRepository;
import com.chm.myfinances.testsupport.fakes.FakeInvestmentSubcategoryRepository;
import com.chm.myfinances.testsupport.fakes.FakePaymentMethodRepository;
import com.chm.myfinances.testsupport.fakes.FakeRecurringTemplateRepository;
import com.chm.myfinances.testsupport.fakes.FakeRecurringTemplateVersionRepository;
import com.chm.myfinances.testsupport.fakes.FakeVehicleRepository;
import com.chm.myfinances.testsupport.mothers.AccountMother;
import com.chm.myfinances.testsupport.mothers.InvestmentHoldingMother;
import com.chm.myfinances.testsupport.mothers.InvestmentProductMother;
import com.chm.myfinances.testsupport.mothers.RecurringTemplateMother;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/**
 * Tests for {@link AuditReferenceLabels}' real, repository-backed constructor: every field it knows
 * how to resolve, plus the explicit non-goals (an unresolved field, and an id that doesn't exist)
 * that keep {@link AuditRecorder}'s fallback to a bare id safe, and the nested references of real
 * snapshots as {@link AuditRecorder} stores them.
 */
class AuditReferenceLabelsTest {

  private final FakeAccountRepository accountRepository = new FakeAccountRepository();
  private final FakeCategoryRepository categoryRepository = new FakeCategoryRepository();
  private final FakeInstitutionRepository institutionRepository = new FakeInstitutionRepository();
  private final FakePaymentMethodRepository paymentMethodRepository =
      new FakePaymentMethodRepository();
  private final FakeVehicleRepository vehicleRepository = new FakeVehicleRepository();
  private final FakeInvestmentCategoryRepository investmentCategoryRepository =
      new FakeInvestmentCategoryRepository();
  private final FakeInvestmentSubcategoryRepository investmentSubcategoryRepository =
      new FakeInvestmentSubcategoryRepository();
  private final FakeInvestmentSegmentRepository investmentSegmentRepository =
      new FakeInvestmentSegmentRepository();
  private final FakeInvestmentProductRepository investmentProductRepository =
      new FakeInvestmentProductRepository();
  private final FakeRecurringTemplateRepository recurringTemplateRepository =
      new FakeRecurringTemplateRepository();

  private final FakeRecurringTemplateVersionRepository recurringTemplateVersionRepository =
      new FakeRecurringTemplateVersionRepository();
  private final FakeInvestmentHoldingRepository investmentHoldingRepository =
      new FakeInvestmentHoldingRepository();

  private final AuditReferenceLabels referenceLabels =
      new AuditReferenceLabels(
          accountRepository,
          categoryRepository,
          institutionRepository,
          paymentMethodRepository,
          vehicleRepository,
          investmentCategoryRepository,
          investmentSubcategoryRepository,
          investmentSegmentRepository,
          investmentProductRepository,
          recurringTemplateRepository,
          recurringTemplateVersionRepository,
          investmentHoldingRepository,
          new HoldingAuditLabels(investmentProductRepository, accountRepository));

  @Test
  void resolvesInstitutionIdToTheInstitutionsName() {
    Institution institution =
        institutionRepository.save(Institution.create(UUID.randomUUID(), "Nubank"));

    assertThat(referenceLabels.resolves("institutionId")).isTrue();
    assertThat(referenceLabels.labelFor("institutionId", institution.getId().toString()))
        .contains("Nubank");
  }

  @Test
  void resolvesCategoryIdToTheCategorysName() {
    Category category =
        categoryRepository.save(
            Category.create(UUID.randomUUID(), "Groceries", CategoryType.EXPENSE));

    assertThat(referenceLabels.labelFor("categoryId", category.getId().toString()))
        .contains("Groceries");
  }

  @Test
  void resolvesEveryAccountFieldNameToTheAccountsName() {
    Account account = accountRepository.save(AccountMother.checking().withName("Checking").build());
    String id = account.getId().toString();

    assertThat(referenceLabels.labelFor("accountId", id)).contains("Checking");
    assertThat(referenceLabels.labelFor("fromAccountId", id)).contains("Checking");
    assertThat(referenceLabels.labelFor("toAccountId", id)).contains("Checking");
  }

  @Test
  void resolvesPaymentMethodIdToItsName() {
    PaymentMethod paymentMethod =
        paymentMethodRepository.save(PaymentMethod.reconstitute(UUID.randomUUID(), "Credit card"));

    assertThat(referenceLabels.labelFor("paymentMethodId", paymentMethod.getId().toString()))
        .contains("Credit card");
  }

  @Test
  void resolvesVehicleIdToItsName() {
    Vehicle vehicle = vehicleRepository.save(Vehicle.create(UUID.randomUUID(), "Civic"));

    assertThat(referenceLabels.labelFor("vehicleId", vehicle.getId().toString())).contains("Civic");
  }

  @Test
  void resolvesInvestmentCategoryIdToItsName() {
    InvestmentCategory category =
        investmentCategoryRepository.save(
            InvestmentCategory.reconstitute(UUID.randomUUID(), "FII"));

    assertThat(referenceLabels.labelFor("investmentCategoryId", category.getId().toString()))
        .contains("FII");
  }

  @Test
  void resolvesInvestmentSubcategoryIdToItsName() {
    InvestmentSubcategory subcategory =
        investmentSubcategoryRepository.save(
            InvestmentSubcategory.reconstitute(UUID.randomUUID(), UUID.randomUUID(), "Papel"));

    assertThat(referenceLabels.labelFor("investmentSubcategoryId", subcategory.getId().toString()))
        .contains("Papel");
  }

  @Test
  void resolvesSegmentIdToTheInvestmentSegmentsName() {
    InvestmentSegment segment =
        investmentSegmentRepository.save(
            InvestmentSegment.reconstitute(UUID.randomUUID(), "Logistics"));

    assertThat(referenceLabels.labelFor("segmentId", segment.getId().toString()))
        .contains("Logistics");
  }

  @Test
  void resolvesBothProductFieldNamesToTheInvestmentProductsName() {
    InvestmentProduct product =
        investmentProductRepository.save(
            InvestmentProductMother.product().withName("KNRI11").build());
    String id = product.getId().toString();

    assertThat(referenceLabels.labelFor("productId", id)).contains("KNRI11");
    assertThat(referenceLabels.labelFor("investmentProductId", id)).contains("KNRI11");
  }

  @Test
  void resolvesTemplateIdToTheRecurringTemplatesDescription() {
    RecurringTemplate template =
        recurringTemplateRepository.save(
            RecurringTemplateMother.template().withDescription("Rent").build());

    assertThat(referenceLabels.labelFor("templateId", template.getId().toString()))
        .contains("Rent");
  }

  @Test
  void resolvesRecurringTemplateVersionIdToItsTemplatesDescription() {
    RecurringTemplate template =
        recurringTemplateRepository.save(
            RecurringTemplateMother.template().withDescription("Rent").build());
    RecurringTemplateVersion version =
        recurringTemplateVersionRepository.save(
            RecurringTemplateVersion.create(
                UUID.randomUUID(), template.getId(), BigDecimal.TEN, 5, YearMonth.of(2026, 1)));

    assertThat(referenceLabels.labelFor("recurringTemplateVersionId", version.getId().toString()))
        .contains("Rent");
  }

  @Test
  void resolvesBothHoldingFieldNamesToProductAndAccount() {
    String id = holdingOf("KNRI11", "XP").getId().toString();

    assertThat(referenceLabels.labelFor("holdingId", id)).contains("KNRI11 (XP)");
    assertThat(referenceLabels.labelFor("investmentHoldingId", id)).contains("KNRI11 (XP)");
  }

  @Test
  void aHoldingWhoseProductNoLongerResolvesHasNoLabel() {
    InvestmentHolding holding =
        investmentHoldingRepository.save(InvestmentHoldingMother.holding().build());

    assertThat(referenceLabels.labelFor("holdingId", holding.getId().toString())).isEmpty();
  }

  @Test
  void tradeLinesGoalAllocationsAndPlanEntriesAreStoredWithTheirProductNames() {
    UUID productId = holdingOf("KNRI11", "XP").getProductId();
    ReferenceValue expected = new ReferenceValue(productId.toString(), "KNRI11");
    Transfer trade =
        Transfer.createTradeConfirmation(
            UUID.randomUUID(),
            LocalDate.of(2026, 1, 1),
            UUID.randomUUID(),
            UUID.randomUUID(),
            "Buy",
            null,
            BigDecimal.ONE,
            TradeConfirmation.of(
                List.of(
                    new TradeConfirmationLine(
                        productId, TradeSide.BUY, BigDecimal.TEN, BigDecimal.ONE, null, false))));
    AllocationPlanVersion plan =
        AllocationPlanVersion.create(
            UUID.randomUUID(),
            UUID.randomUUID(),
            List.of(new AllocationPlanEntry(productId, new BigDecimal("100"))),
            YearMonth.of(2026, 1));
    GoalAllocation allocation =
        GoalAllocation.create(UUID.randomUUID(), UUID.randomUUID(), productId, BigDecimal.TEN);

    assertThat(storedItem("tradeConfirmationLines", trade.toAuditSnapshot()))
        .containsEntry("productId", expected);
    assertThat(storedItem("entries", plan.toAuditSnapshot()))
        .containsEntry("investmentProductId", expected);
    assertThat(
            storedItem("allocations", Map.of("allocations", List.of(allocation.toAuditSnapshot()))))
        .containsEntry("productId", expected);
  }

  /** The first record of {@code field} as an {@link AuditRecorder} stores a create. */
  private Map<String, Object> storedItem(String field, Map<String, Object> snapshot) {
    FakeAuditLog auditLog = new FakeAuditLog();
    new AuditRecorder(auditLog, referenceLabels)
        .recordCreate(AuditEntityType.TRANSFER, UUID.randomUUID(), null, snapshot);
    List<?> items = (List<?>) auditLog.onlyEntry().changes().get(field).to();
    @SuppressWarnings("unchecked")
    Map<String, Object> first = (Map<String, Object>) items.get(0);
    return first;
  }

  private InvestmentHolding holdingOf(String productName, String accountName) {
    InvestmentProduct product =
        investmentProductRepository.save(
            InvestmentProductMother.product().withName(productName).build());
    Account account =
        accountRepository.save(AccountMother.investment().withName(accountName).build());
    return investmentHoldingRepository.save(
        InvestmentHoldingMother.holding()
            .withProductId(product.getId())
            .withAccountId(account.getId())
            .build());
  }

  @Test
  void theEntrysOwnAggregateIdDoesNotResolve() {
    assertThat(referenceLabels.resolves("budgetId")).isFalse();
    assertThat(referenceLabels.labelFor("budgetId", UUID.randomUUID().toString())).isEmpty();
    assertThat(referenceLabels.resolves("planId")).isFalse();
  }

  @Test
  void anIdThatDoesNotExistResolvesToEmpty() {
    assertThat(referenceLabels.labelFor("institutionId", UUID.randomUUID().toString())).isEmpty();
  }

  @Test
  void noneResolvesNothing() {
    AuditReferenceLabels none = AuditReferenceLabels.none();

    assertThat(none.resolves("institutionId")).isFalse();
  }
}
