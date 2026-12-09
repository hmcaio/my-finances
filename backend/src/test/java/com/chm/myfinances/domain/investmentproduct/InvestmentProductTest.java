package com.chm.myfinances.domain.investmentproduct;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.chm.myfinances.domain.shared.TextFieldConstraints;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;

/**
 * Domain-level unit tests for {@link InvestmentProduct}'s F022 shape (ADR 0020): pure taxonomy, no
 * {@code accountId}/{@code closedDate}, an optional {@code additionalNotes}. Pure JUnit (ADR 0004).
 */
class InvestmentProductTest {

  private static final UUID CATEGORY_ID = UUID.randomUUID();
  private static final UUID SUBCATEGORY_ID = UUID.randomUUID();

  private static InvestmentProduct newProduct() {
    return InvestmentProduct.create(
        UUID.randomUUID(), CATEGORY_ID, SUBCATEGORY_ID, "Tesouro Selic 2029", null);
  }

  @Test
  void createsWithGivenFields() {
    UUID id = UUID.randomUUID();

    InvestmentProduct product =
        InvestmentProduct.create(
            id, CATEGORY_ID, SUBCATEGORY_ID, "Tesouro Selic 2029", "matures 2029");

    assertThat(product.getId()).isEqualTo(id);
    assertThat(product.getInvestmentCategoryId()).isEqualTo(CATEGORY_ID);
    assertThat(product.getInvestmentSubcategoryId()).isEqualTo(SUBCATEGORY_ID);
    assertThat(product.getName()).isEqualTo("Tesouro Selic 2029");
    assertThat(product.getAdditionalNotes()).isEqualTo("matures 2029");
  }

  @Test
  void subcategoryAndNotesAreOptional() {
    InvestmentProduct product =
        InvestmentProduct.create(UUID.randomUUID(), CATEGORY_ID, null, "Bitcoin", null);

    assertThat(product.getInvestmentSubcategoryId()).isNull();
    assertThat(product.getAdditionalNotes()).isNull();
  }

  @Test
  void reconstituteRebuildsFromPersistedState() {
    InvestmentProduct product =
        InvestmentProduct.reconstitute(UUID.randomUUID(), CATEGORY_ID, null, "Bitcoin", "note");

    assertThat(product.getAdditionalNotes()).isEqualTo("note");
  }

  @Test
  void editReplacesNameClassificationAndNotes() {
    InvestmentProduct product = newProduct();
    UUID otherCategory = UUID.randomUUID();

    product.edit(otherCategory, null, "Tesouro IPCA+ 2035", "tax-exempt");

    assertThat(product.getInvestmentCategoryId()).isEqualTo(otherCategory);
    assertThat(product.getInvestmentSubcategoryId()).isNull();
    assertThat(product.getName()).isEqualTo("Tesouro IPCA+ 2035");
    assertThat(product.getAdditionalNotes()).isEqualTo("tax-exempt");
  }

  @Test
  void aRejectedEditLeavesTheProductUntouched() {
    InvestmentProduct product = newProduct();

    assertThatThrownBy(() -> product.edit(UUID.randomUUID(), null, " ", null))
        .isInstanceOf(IllegalArgumentException.class)
        .hasMessage("name must not be blank");
    assertThatThrownBy(() -> product.edit(null, null, "X", null))
        .isInstanceOf(NullPointerException.class)
        .hasMessage("investmentCategoryId must not be null");

    assertThat(product.getInvestmentCategoryId()).isEqualTo(CATEGORY_ID);
    assertThat(product.getName()).isEqualTo("Tesouro Selic 2029");
  }

  @Test
  void createRejectsMissingRequiredReferences() {
    assertThatThrownBy(() -> InvestmentProduct.create(null, CATEGORY_ID, null, "Bitcoin", null))
        .isInstanceOf(NullPointerException.class)
        .hasMessage("id must not be null");
    assertThatThrownBy(
            () -> InvestmentProduct.create(UUID.randomUUID(), null, null, "Bitcoin", null))
        .isInstanceOf(NullPointerException.class)
        .hasMessage("investmentCategoryId must not be null");
  }

  @ParameterizedTest
  @NullAndEmptySource
  @ValueSource(strings = {"  "})
  void createRejectsBlankOrNullName(String name) {
    assertThatThrownBy(
            () -> InvestmentProduct.create(UUID.randomUUID(), CATEGORY_ID, null, name, null))
        .isInstanceOf(IllegalArgumentException.class)
        .hasMessage("name must not be blank");
  }

  @Test
  void acceptsNameAtMaxLengthAndRejectsOverIt() {
    String atMax = "a".repeat(TextFieldConstraints.MAX_NAME_LENGTH);
    String overMax = "a".repeat(TextFieldConstraints.MAX_NAME_LENGTH + 1);

    assertThat(
            InvestmentProduct.create(UUID.randomUUID(), CATEGORY_ID, null, atMax, null).getName())
        .isEqualTo(atMax);
    assertThatThrownBy(
            () -> InvestmentProduct.create(UUID.randomUUID(), CATEGORY_ID, null, overMax, null))
        .isInstanceOf(IllegalArgumentException.class)
        .hasMessage("name must not exceed 100 characters");
    InvestmentProduct product = newProduct();
    assertThatThrownBy(() -> product.edit(CATEGORY_ID, null, overMax, null))
        .isInstanceOf(IllegalArgumentException.class)
        .hasMessage("name must not exceed 100 characters");
  }

  @Test
  void acceptsNotesAtMaxLengthAndRejectsOverIt() {
    String atMax = "a".repeat(TextFieldConstraints.MAX_ADDITIONAL_NOTES_LENGTH);
    String overMax = "a".repeat(TextFieldConstraints.MAX_ADDITIONAL_NOTES_LENGTH + 1);

    assertThat(
            InvestmentProduct.create(UUID.randomUUID(), CATEGORY_ID, null, "X", atMax)
                .getAdditionalNotes())
        .isEqualTo(atMax);
    assertThatThrownBy(
            () -> InvestmentProduct.create(UUID.randomUUID(), CATEGORY_ID, null, "X", overMax))
        .isInstanceOf(IllegalArgumentException.class)
        .hasMessage("additionalNotes must not exceed 500 characters");
    InvestmentProduct product = newProduct();
    assertThatThrownBy(() -> product.edit(CATEGORY_ID, null, "X", overMax))
        .isInstanceOf(IllegalArgumentException.class)
        .hasMessage("additionalNotes must not exceed 500 characters");
  }

  // F026 (ADR 0023): optional ticker/segmentId, generalized fields usable by any product.

  @Test
  void theShortFactoryOverloadsLeaveTickerAndSegmentNull() {
    InvestmentProduct product = newProduct();

    assertThat(product.getTicker()).isNull();
    assertThat(product.getSegmentId()).isNull();
  }

  @Test
  void createCarriesTickerAndSegmentId() {
    UUID segmentId = UUID.randomUUID();

    InvestmentProduct product =
        InvestmentProduct.create(
            UUID.randomUUID(), CATEGORY_ID, SUBCATEGORY_ID, "KNRI11", null, "KNRI11", segmentId);

    assertThat(product.getTicker()).isEqualTo("KNRI11");
    assertThat(product.getSegmentId()).isEqualTo(segmentId);
  }

  @Test
  void tickerAndSegmentIdAreOptionalOnTheLongFactoryOverload() {
    InvestmentProduct product =
        InvestmentProduct.create(
            UUID.randomUUID(), CATEGORY_ID, SUBCATEGORY_ID, "Tesouro Selic 2029", null, null, null);

    assertThat(product.getTicker()).isNull();
    assertThat(product.getSegmentId()).isNull();
  }

  @Test
  void reconstituteCarriesTickerAndSegmentId() {
    UUID segmentId = UUID.randomUUID();

    InvestmentProduct product =
        InvestmentProduct.reconstitute(
            UUID.randomUUID(), CATEGORY_ID, null, "KNRI11", null, "KNRI11", segmentId);

    assertThat(product.getTicker()).isEqualTo("KNRI11");
    assertThat(product.getSegmentId()).isEqualTo(segmentId);
  }

  @Test
  void theLongEditOverloadReplacesTickerAndSegmentId() {
    InvestmentProduct product = newProduct();
    UUID segmentId = UUID.randomUUID();

    product.edit(CATEGORY_ID, SUBCATEGORY_ID, "KNRI11", null, "KNRI11", segmentId);

    assertThat(product.getTicker()).isEqualTo("KNRI11");
    assertThat(product.getSegmentId()).isEqualTo(segmentId);
  }

  @Test
  void theShortEditOverloadClearsTickerAndSegmentId() {
    InvestmentProduct product =
        InvestmentProduct.create(
            UUID.randomUUID(),
            CATEGORY_ID,
            SUBCATEGORY_ID,
            "KNRI11",
            null,
            "KNRI11",
            UUID.randomUUID());

    product.edit(CATEGORY_ID, SUBCATEGORY_ID, "KNRI11", null);

    assertThat(product.getTicker()).isNull();
    assertThat(product.getSegmentId()).isNull();
  }

  @Test
  void tickerAcceptsNameAtMaxLengthAndRejectsOverIt() {
    String atMax = "a".repeat(TextFieldConstraints.MAX_NAME_LENGTH);
    String overMax = "a".repeat(TextFieldConstraints.MAX_NAME_LENGTH + 1);

    assertThat(
            InvestmentProduct.create(UUID.randomUUID(), CATEGORY_ID, null, "X", null, atMax, null)
                .getTicker())
        .isEqualTo(atMax);
    assertThatThrownBy(
            () ->
                InvestmentProduct.create(
                    UUID.randomUUID(), CATEGORY_ID, null, "X", null, overMax, null))
        .isInstanceOf(IllegalArgumentException.class)
        .hasMessage("ticker must not exceed 100 characters");
    InvestmentProduct product = newProduct();
    assertThatThrownBy(() -> product.edit(CATEGORY_ID, null, "X", null, overMax, null))
        .isInstanceOf(IllegalArgumentException.class)
        .hasMessage("ticker must not exceed 100 characters");
  }
}
