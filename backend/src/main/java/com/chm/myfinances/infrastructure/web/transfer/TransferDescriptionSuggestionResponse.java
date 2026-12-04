package com.chm.myfinances.infrastructure.web.transfer;

import com.chm.myfinances.domain.transfer.TransferDescriptionSuggestion;
import java.util.UUID;

/** API representation of one {@link TransferDescriptionSuggestion} (F042). */
public record TransferDescriptionSuggestionResponse(
    String description, UUID fromAccountId, UUID toAccountId) {

  public static TransferDescriptionSuggestionResponse from(
      TransferDescriptionSuggestion suggestion) {
    return new TransferDescriptionSuggestionResponse(
        suggestion.description(), suggestion.fromAccountId(), suggestion.toAccountId());
  }
}
