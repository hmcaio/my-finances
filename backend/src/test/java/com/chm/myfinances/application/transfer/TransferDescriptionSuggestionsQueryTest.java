package com.chm.myfinances.application.transfer;

import static org.assertj.core.api.Assertions.assertThat;

import com.chm.myfinances.domain.transfer.TransferDescriptionSuggestion;
import com.chm.myfinances.testsupport.fakes.FakeTransferRepository;
import com.chm.myfinances.testsupport.mothers.TransferMother;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;

/** {@link TransferDescriptionSuggestionsQuery} over the fake repository (F042). */
class TransferDescriptionSuggestionsQueryTest {

  private final FakeTransferRepository transferRepository = new FakeTransferRepository();
  private final TransferDescriptionSuggestionsQuery query =
      new TransferDescriptionSuggestionsQuery(transferRepository);

  @Test
  void returnsTheLatestPlainTransferOfEachDescriptionNewestFirst() {
    transferRepository.save(
        TransferMother.transfer()
            .withDate(LocalDate.of(2026, 3, 1))
            .withDescription("Poupança")
            .build());
    transferRepository.save(
        TransferMother.transfer()
            .withDate(LocalDate.of(2026, 3, 2))
            .withDescription("Card bill")
            .build());
    transferRepository.save(
        TransferMother.transfer()
            .withDate(LocalDate.of(2026, 3, 3))
            .withDescription("POUPANCA")
            .build());

    assertThat(query.findAll())
        .extracting(TransferDescriptionSuggestion::description)
        .containsExactly("POUPANCA", "Card bill");
  }

  @Test
  void keepsOnlyTheThousandNewestDescriptions() {
    LocalDate oldest = LocalDate.of(2020, 1, 1);
    for (int i = 0; i <= TransferDescriptionSuggestionsQuery.MAX_SUGGESTIONS; i++) {
      transferRepository.save(
          TransferMother.transfer()
              .withDate(oldest.plusDays(i))
              .withDescription("Entry " + i)
              .build());
    }

    assertThat(query.findAll())
        .hasSize(1000)
        .extracting(TransferDescriptionSuggestion::description)
        .startsWith("Entry 1000")
        .doesNotContain("Entry 0");
  }

  @Test
  void isEmptyWithoutHistory() {
    assertThat(query.findAll()).isEmpty();
  }
}
