package com.chm.myfinances.infrastructure.web.transaction;

import com.chm.myfinances.domain.transaction.FuelType;
import com.chm.myfinances.domain.transaction.TransactionDescriptionSuggestion;
import java.util.UUID;

/** API representation of one {@link TransactionDescriptionSuggestion} (F042). */
public record TransactionDescriptionSuggestionResponse(
    String description,
    UUID categoryId,
    UUID accountId,
    UUID paymentMethodId,
    UUID vehicleId,
    FuelType fuelType) {

  public static TransactionDescriptionSuggestionResponse from(
      TransactionDescriptionSuggestion suggestion) {
    return new TransactionDescriptionSuggestionResponse(
        suggestion.description(),
        suggestion.categoryId(),
        suggestion.accountId(),
        suggestion.paymentMethodId(),
        suggestion.vehicleId(),
        suggestion.fuelType());
  }
}
