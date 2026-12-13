package com.chm.myfinances.application.ledger;

import static org.assertj.core.api.Assertions.assertThat;

import com.chm.myfinances.application.ledger.LedgerRecurringSection.PendingRow;
import com.chm.myfinances.application.ledger.LedgerRecurringSection.UpcomingRow;
import com.chm.myfinances.application.recurringtemplate.RecurringOccurrenceCatchUpService;
import com.chm.myfinances.domain.category.Category;
import com.chm.myfinances.domain.category.CategoryType;
import com.chm.myfinances.domain.recurringtemplate.RecurringTemplate;
import com.chm.myfinances.testsupport.TestClocks;
import com.chm.myfinances.testsupport.fakes.FakeAuditLog;
import com.chm.myfinances.testsupport.fakes.FakeCategoryRepository;
import com.chm.myfinances.testsupport.fakes.FakeIdGenerator;
import com.chm.myfinances.testsupport.fakes.FakePendingRecurringOccurrenceRepository;
import com.chm.myfinances.testsupport.fakes.FakeRecurringTemplateRepository;
import com.chm.myfinances.testsupport.fakes.FakeRecurringTemplateVersionRepository;
import com.chm.myfinances.testsupport.mothers.RecurringTemplateMother;
import com.chm.myfinances.testsupport.mothers.RecurringTemplateVersionMother;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** F043: the pending and upcoming occurrences of a month, filtered like the Ledger's list. */
class LedgerRecurringSectionQueryTest {

  private static final LocalDate TODAY = LocalDate.of(2026, 3, 15);
  private static final YearMonth FEBRUARY = YearMonth.of(2026, 2);
  private static final YearMonth MARCH = YearMonth.of(2026, 3);
  private static final YearMonth APRIL = YearMonth.of(2026, 4);

  private final FakeRecurringTemplateRepository templateRepository =
      new FakeRecurringTemplateRepository();
  private final FakeRecurringTemplateVersionRepository versionRepository =
      new FakeRecurringTemplateVersionRepository();
  private final FakePendingRecurringOccurrenceRepository pendingRepository =
      new FakePendingRecurringOccurrenceRepository();
  private final FakeCategoryRepository categoryRepository = new FakeCategoryRepository();
  private final LedgerRecurringSectionQuery query =
      new LedgerRecurringSectionQuery(
          new RecurringOccurrenceCatchUpService(
              templateRepository,
              versionRepository,
              pendingRepository,
              new FakeIdGenerator(),
              TestClocks.fixedAtStartOf(TODAY),
              new FakeAuditLog().recorder()),
          templateRepository,
          versionRepository,
          pendingRepository,
          categoryRepository);

  private UUID billsId;
  private UUID salaryId;
  private final UUID checkingId = UUID.randomUUID();
  private final UUID savingsId = UUID.randomUUID();

  @BeforeEach
  void setUp() {
    billsId = category("Bills", CategoryType.EXPENSE);
    salaryId = category("Salary", CategoryType.INCOME);
  }

  private UUID category(String name, CategoryType type) {
    return categoryRepository.save(Category.create(UUID.randomUUID(), name, type)).getId();
  }

  /** A template generated up to {@code generated}, with one version since January. */
  private RecurringTemplate template(
      String description,
      UUID categoryId,
      UUID accountId,
      String amount,
      int dayOfMonth,
      YearMonth generated) {
    RecurringTemplate template =
        RecurringTemplateMother.template()
            .withDescription(description)
            .withCategoryId(categoryId)
            .withAccountId(accountId)
            .build();
    template.advanceLastGeneratedFor(generated);
    templateRepository.save(template);
    versionRepository.save(
        RecurringTemplateVersionMother.version()
            .withTemplateId(template.getId())
            .withAmount(new BigDecimal(amount))
            .withDayOfMonth(dayOfMonth)
            .withEffectiveFrom(YearMonth.of(2026, 1))
            .build());
    return template;
  }

  private RecurringTemplate bill(String description, int dayOfMonth) {
    return template(description, billsId, checkingId, "100.00", dayOfMonth, FEBRUARY);
  }

  private static LedgerFilter filter(
      LedgerEntryType type, Set<UUID> accounts, Set<UUID> categories, String search) {
    return new LedgerFilter(null, null, type, accounts, categories, null, search);
  }

  private static List<String> descriptions(LedgerRecurringSection section) {
    return Stream.concat(
            section.pending().stream().map(PendingRow::description),
            section.upcoming().stream().map(UpcomingRow::description))
        .toList();
  }

  @Test
  void catchUpRunsFirstSoADayThatPassedIsPendingNotUpcoming() {
    RecurringTemplate rent = bill("Rent", 15);

    LedgerRecurringSection section = query.section(MARCH, LedgerFilter.none());

    assertThat(section.upcoming()).isEmpty();
    assertThat(section.pending())
        .containsExactly(
            new PendingRow(
                pendingRepository.findAll().get(0).getId(),
                rent.getId(),
                TODAY,
                new BigDecimal("100.00"),
                "Rent",
                billsId,
                checkingId));
  }

  @Test
  void pendingRowsAreThoseDueInTheMonthOnly() {
    template("Rent", billsId, checkingId, "100.00", 5, YearMonth.of(2025, 12));

    assertThat(query.section(MARCH, LedgerFilter.none()).pending())
        .extracting(PendingRow::dueDate)
        .containsExactly(LocalDate.of(2026, 3, 5));
    assertThat(query.section(FEBRUARY, LedgerFilter.none()).pending())
        .extracting(PendingRow::dueDate)
        .containsExactly(LocalDate.of(2026, 2, 5));
  }

  @Test
  void templatesNotYetDueAreUpcoming() {
    RecurringTemplate internet = bill("Internet", 20);
    RecurringTemplate rent = bill("Rent", 5);

    assertThat(query.section(MARCH, LedgerFilter.none()).upcoming())
        .containsExactly(
            new UpcomingRow(
                internet.getId(),
                LocalDate.of(2026, 3, 20),
                new BigDecimal("100.00"),
                "Internet",
                billsId,
                checkingId));
    LedgerRecurringSection april = query.section(APRIL, LedgerFilter.none());
    assertThat(april.pending()).isEmpty();
    assertThat(april.upcoming())
        .extracting(UpcomingRow::templateId)
        .containsExactly(rent.getId(), internet.getId());
  }

  @Test
  void aStoppedTemplateHasNoRow() {
    RecurringTemplate gym = bill("Gym", 20);
    gym.close();
    templateRepository.save(gym);

    assertThat(descriptions(query.section(MARCH, LedgerFilter.none()))).isEmpty();
  }

  @Test
  void aConfirmedOrDismissedMonthHasNoRow() {
    bill("Rent", 5);
    query.section(MARCH, LedgerFilter.none());
    // Confirming and dismissing both delete the occurrence; the cursor stays past the month.
    pendingRepository.deleteById(pendingRepository.findAll().get(0).getId());

    assertThat(descriptions(query.section(MARCH, LedgerFilter.none()))).isEmpty();
  }

  @Test
  void filtersApplyThroughTheTemplate() {
    bill("Rent", 5);
    template("Café plan", billsId, savingsId, "20.00", 20, FEBRUARY);
    template("Paycheck", salaryId, checkingId, "3000.00", 25, FEBRUARY);

    assertThat(descriptions(query.section(MARCH, filter(null, Set.of(savingsId), null, null))))
        .containsExactly("Café plan");
    assertThat(descriptions(query.section(MARCH, filter(null, null, Set.of(salaryId), null))))
        .containsExactly("Paycheck");
    assertThat(descriptions(query.section(MARCH, filter(LedgerEntryType.INCOME, null, null, null))))
        .containsExactly("Paycheck");
    assertThat(
            descriptions(query.section(MARCH, filter(LedgerEntryType.EXPENSE, null, null, null))))
        .containsExactly("Rent", "Café plan");
    assertThat(descriptions(query.section(MARCH, filter(null, null, null, "cafe"))))
        .containsExactly("Café plan");
    assertThat(
            descriptions(
                query.section(MARCH, filter(LedgerEntryType.INCOME, null, Set.of(billsId), null))))
        .isEmpty();
  }

  @Test
  void aTypeThatNoCategoryHasMatchesNothing() {
    FakeCategoryRepository onlyExpenses = new FakeCategoryRepository();
    onlyExpenses.save(Category.create(billsId, "Bills", CategoryType.EXPENSE));
    bill("Rent", 20);
    LedgerRecurringSectionQuery noIncome =
        new LedgerRecurringSectionQuery(
            new RecurringOccurrenceCatchUpService(
                templateRepository,
                versionRepository,
                pendingRepository,
                new FakeIdGenerator(),
                TestClocks.fixedAtStartOf(TODAY),
                new FakeAuditLog().recorder()),
            templateRepository,
            versionRepository,
            pendingRepository,
            onlyExpenses);

    assertThat(
            descriptions(noIncome.section(MARCH, filter(LedgerEntryType.INCOME, null, null, null))))
        .isEmpty();
  }

  @Test
  void aTransferTypeOrAPaymentMethodReturnsNothingWithoutReading() {
    bill("Rent", 5);
    LedgerFilter paymentMethod =
        new LedgerFilter(null, null, null, null, null, Set.of(UUID.randomUUID()), null);

    assertThat(
            descriptions(query.section(MARCH, filter(LedgerEntryType.TRANSFER, null, null, null))))
        .isEmpty();
    assertThat(descriptions(query.section(MARCH, paymentMethod))).isEmpty();
    // Catch-up did not run either.
    assertThat(pendingRepository.findAll()).isEmpty();
  }

  @Test
  void rowsAreByDateThenDescription() {
    bill("Water", 20);
    bill("água", 20);
    bill("Zoo", 18);
    bill("Gas", 3);
    bill("Aluguel", 3);

    LedgerRecurringSection section = query.section(MARCH, LedgerFilter.none());

    assertThat(section.pending())
        .extracting(PendingRow::description)
        .containsExactly("Aluguel", "Gas");
    assertThat(section.upcoming())
        .extracting(UpcomingRow::description)
        .containsExactly("Zoo", "água", "Water");
  }

  @Test
  void toGoIsTheNetOfThePendingAndUpcomingAmounts() {
    bill("Rent", 5);
    bill("Internet", 20);
    template("Paycheck", salaryId, checkingId, "3000.00", 25, FEBRUARY);

    assertThat(query.section(MARCH, LedgerFilter.none()).toGo()).isEqualByComparingTo("2800.00");
  }
}
