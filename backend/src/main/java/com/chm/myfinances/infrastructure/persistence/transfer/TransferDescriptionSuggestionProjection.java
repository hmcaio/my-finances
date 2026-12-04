package com.chm.myfinances.infrastructure.persistence.transfer;

import java.util.UUID;

/**
 * Spring Data interface projection for {@code TransferJpaRepository.findDescriptionSuggestions}
 * (F042). The native query quotes its column aliases so they keep this camel case.
 */
interface TransferDescriptionSuggestionProjection {

  String getDescription();

  UUID getFromAccountId();

  UUID getToAccountId();
}
