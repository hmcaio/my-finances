package com.chm.myfinances.infrastructure.persistence.recurringtemplate;

import static org.assertj.core.api.Assertions.assertThat;

import com.chm.myfinances.domain.account.AccountRepository;
import com.chm.myfinances.domain.account.AccountType;
import com.chm.myfinances.domain.category.CategoryRepository;
import com.chm.myfinances.domain.category.CategoryType;
import com.chm.myfinances.domain.institution.InstitutionRepository;
import com.chm.myfinances.domain.recurringtemplate.RecurringTemplate;
import com.chm.myfinances.domain.recurringtemplate.RecurringTemplateFilter;
import com.chm.myfinances.domain.recurringtemplate.RecurringTemplateRepository;
import com.chm.myfinances.testsupport.DatabaseIntegrationTest;
import com.chm.myfinances.testsupport.mothers.TestFixtures;
import java.time.YearMonth;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/**
 * Persistence-layer integration test for {@link RecurringTemplateRepositoryAdapter}, against a real
 * Testcontainers Postgres (ADR 0010) - including the {@code lastGeneratedFor} {@code
 * YearMonth}<->first-of-month-{@code date} round trip.
 */
@DatabaseIntegrationTest
class RecurringTemplateRepositoryAdapterTest {

  @Autowired private InstitutionRepository institutionRepository;
  @Autowired private RecurringTemplateRepository templateRepository;
  @Autowired private CategoryRepository categoryRepository;
  @Autowired private AccountRepository accountRepository;

  private UUID categoryId;
  private UUID accountId;

  @BeforeEach
  void setUp() {
    categoryId =
        TestFixtures.category(categoryRepository, "Rent Test", CategoryType.EXPENSE).getId();
    accountId =
        TestFixtures.checkingAccount(accountRepository, institutionRepository, "Checking").getId();
  }

  @Test
  void savesAndReloadsATemplate() {
    RecurringTemplate template =
        RecurringTemplate.create(UUID.randomUUID(), categoryId, accountId, "Rent");

    templateRepository.save(template);

    Optional<RecurringTemplate> reloaded = templateRepository.findById(template.getId());
    assertThat(reloaded).isPresent();
    assertThat(reloaded.get().getDescription()).isEqualTo("Rent");
    assertThat(reloaded.get().isActive()).isTrue();
    assertThat(reloaded.get().getLastGeneratedFor()).isNull();
  }

  @Test
  void roundTripsLastGeneratedForAsAYearMonth() {
    RecurringTemplate template =
        RecurringTemplate.create(UUID.randomUUID(), categoryId, accountId, "Rent");
    template.advanceLastGeneratedFor(YearMonth.of(2026, 4));
    templateRepository.save(template);

    RecurringTemplate reloaded = templateRepository.findById(template.getId()).orElseThrow();

    assertThat(reloaded.getLastGeneratedFor()).isEqualTo(YearMonth.of(2026, 4));
  }

  @Test
  void findAllActiveExcludesStoppedTemplates() {
    RecurringTemplate active =
        templateRepository.save(
            RecurringTemplate.create(UUID.randomUUID(), categoryId, accountId, "Active"));
    RecurringTemplate stopped =
        RecurringTemplate.create(UUID.randomUUID(), categoryId, accountId, "Stopped");
    stopped.close();
    templateRepository.save(stopped);

    assertThat(templateRepository.findAllActive())
        .extracting(RecurringTemplate::getId)
        .containsExactly(active.getId());
  }

  @Test
  void findByAccountIdReturnsOnlyTemplatesForThatAccount() {
    UUID otherAccountId =
        TestFixtures.account(
                accountRepository, institutionRepository, "Savings", AccountType.SAVINGS)
            .getId();
    RecurringTemplate onTarget =
        templateRepository.save(
            RecurringTemplate.create(UUID.randomUUID(), categoryId, accountId, "On account"));
    templateRepository.save(
        RecurringTemplate.create(UUID.randomUUID(), categoryId, otherAccountId, "Elsewhere"));

    assertThat(templateRepository.findByAccountId(accountId))
        .extracting(RecurringTemplate::getId)
        .containsExactly(onTarget.getId());
  }

  @Test
  void findAllReturnsEveryTemplate() {
    RecurringTemplate a =
        templateRepository.save(
            RecurringTemplate.create(UUID.randomUUID(), categoryId, accountId, "A"));
    RecurringTemplate b =
        templateRepository.save(
            RecurringTemplate.create(UUID.randomUUID(), categoryId, accountId, "B"));

    assertThat(templateRepository.findAll())
        .extracting(RecurringTemplate::getId)
        .contains(a.getId(), b.getId());
  }

  @Test
  void existsByCategoryIdReflectsWhetherAnyTemplateReferencesIt() {
    // Backs CategoryService's delete guard (post-F007 schema audit): a category with a template
    // but no transactions must still be undeletable.
    assertThat(templateRepository.existsByCategoryId(categoryId)).isFalse();

    templateRepository.save(
        RecurringTemplate.create(UUID.randomUUID(), categoryId, accountId, "Rent"));

    assertThat(templateRepository.existsByCategoryId(categoryId)).isTrue();
  }

  private UUID saveTemplate(UUID ofCategory, UUID onAccount, String description) {
    return templateRepository
        .save(RecurringTemplate.create(UUID.randomUUID(), ofCategory, onAccount, description))
        .getId();
  }

  private List<UUID> matching(
      Set<UUID> accountIds, Set<UUID> categoryIds, Set<UUID> typeCategoryIds, String searchText) {
    return templateRepository
        .findMatching(
            new RecurringTemplateFilter(accountIds, categoryIds, typeCategoryIds, searchText))
        .stream()
        .map(RecurringTemplate::getId)
        .toList();
  }

  @Test
  void findMatchingFiltersByAccountCategoryAndTheTypesCategories() {
    UUID savingsId =
        TestFixtures.account(
                accountRepository, institutionRepository, "Savings", AccountType.SAVINGS)
            .getId();
    UUID gymId =
        TestFixtures.category(categoryRepository, "Gym Test", CategoryType.EXPENSE).getId();
    UUID rent = saveTemplate(categoryId, accountId, "Rent");
    UUID gym = saveTemplate(gymId, savingsId, "Gym");

    assertThat(matching(Set.of(accountId), null, null, null)).containsExactly(rent);
    assertThat(matching(Set.of(savingsId), null, null, null)).containsExactly(gym);
    assertThat(matching(null, Set.of(gymId), null, null)).containsExactly(gym);
    assertThat(matching(null, null, Set.of(categoryId), null)).containsExactly(rent);
    assertThat(matching(null, Set.of(categoryId, gymId), Set.of(gymId), null)).containsExactly(gym);
    assertThat(matching(null, Set.of(categoryId), Set.of(gymId), null)).isEmpty();
    assertThat(matching(null, null, null, null)).contains(rent, gym);
  }

  @Test
  void findMatchingSearchesTheDescriptionIgnoringCaseAndAccents() {
    UUID cafe = saveTemplate(categoryId, accountId, "Café da manhã");
    UUID percent = saveTemplate(categoryId, accountId, "100% cotton");
    saveTemplate(categoryId, accountId, "Rent");

    assertThat(matching(Set.of(accountId), null, null, "CAFE DA")).containsExactly(cafe);
    assertThat(matching(Set.of(accountId), null, null, "%")).containsExactly(percent);
  }

  @Test
  void findMatchingReturnsStoppedTemplatesTooInIdOrder() {
    RecurringTemplate stopped =
        RecurringTemplate.create(
            UUID.fromString("00000000-0000-0000-0000-0000000f0431"),
            categoryId,
            accountId,
            "Stopped");
    stopped.close();
    templateRepository.save(stopped);
    UUID active =
        templateRepository
            .save(
                RecurringTemplate.create(
                    UUID.fromString("00000000-0000-0000-0000-0000000f0432"),
                    categoryId,
                    accountId,
                    "Active"))
            .getId();

    assertThat(matching(Set.of(accountId), null, null, null))
        .containsExactly(stopped.getId(), active);
  }
}
