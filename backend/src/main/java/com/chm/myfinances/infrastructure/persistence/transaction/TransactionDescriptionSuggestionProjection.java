package com.chm.myfinances.infrastructure.persistence.transaction;

import java.util.UUID;

/**
 * Spring Data interface projection for {@code TransactionJpaRepository.findDescriptionSuggestions}
 * (F042). The native query quotes its column aliases so they keep this camel case.
 */
interface TransactionDescriptionSuggestionProjection {

  String getDescription();

  UUID getCategoryId();

  UUID getAccountId();

  UUID getPaymentMethodId();

  UUID getVehicleId();

  String getFuelType();
}
