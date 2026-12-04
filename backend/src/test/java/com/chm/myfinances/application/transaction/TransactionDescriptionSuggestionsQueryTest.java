package com.chm.myfinances.application.transaction;

import static org.assertj.core.api.Assertions.assertThat;

import com.chm.myfinances.domain.transaction.TransactionDescriptionSuggestion;
import com.chm.myfinances.testsupport.fakes.FakeTransactionRepository;
import com.chm.myfinances.testsupport.mothers.TransactionMother;
import java.time.LocalDate;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** {@link TransactionDescriptionSuggestionsQuery} over the fake repository (F042). */
class TransactionDescriptionSuggestionsQueryTest {

  private final FakeTransactionRepository transactionRepository = new FakeTransactionRepository();
  private final TransactionDescriptionSuggestionsQuery query =
      new TransactionDescriptionSuggestionsQuery(transactionRepository);
  private final UUID categoryId = UUID.randomUUID();

  @Test
  void returnsTheLatestRowOfEachDescriptionNewestFirst() {
    transactionRepository.save(
        TransactionMother.expense()
            .withCategoryId(categoryId)
            .withDate(LocalDate.of(2026, 3, 1))
            .withDescription("Café")
            .build());
    transactionRepository.save(
        TransactionMother.expense()
            .withCategoryId(categoryId)
            .withDate(LocalDate.of(2026, 3, 3))
            .withDescription(" cafe ")
            .build());
    transactionRepository.save(
        TransactionMother.expense()
            .withCategoryId(categoryId)
            .withDate(LocalDate.of(2026, 3, 2))
            .withDescription("Bus")
            .build());

    assertThat(query.findAll())
        .extracting(TransactionDescriptionSuggestion::description)
        .containsExactly(" cafe ", "Bus");
  }

  @Test
  void keepsOnlyTheThousandNewestDescriptions() {
    LocalDate oldest = LocalDate.of(2020, 1, 1);
    for (int i = 0; i <= TransactionDescriptionSuggestionsQuery.MAX_SUGGESTIONS; i++) {
      transactionRepository.save(
          TransactionMother.expense()
              .withCategoryId(categoryId)
              .withDate(oldest.plusDays(i))
              .withDescription("Entry " + i)
              .build());
    }

    assertThat(query.findAll())
        .hasSize(1000)
        .extracting(TransactionDescriptionSuggestion::description)
        .startsWith("Entry 1000")
        .doesNotContain("Entry 0");
  }

  @Test
  void isEmptyWithoutHistory() {
    assertThat(query.findAll()).isEmpty();
  }
}
