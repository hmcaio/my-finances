package com.chm.myfinances.domain.transaction;

import java.util.UUID;

/**
 * The latest transaction of one description and category (F042, PRD S6.1): what picking that
 * description in a form may fill. {@code vehicleId}/{@code fuelType} are null outside fuel
 * purchases.
 */
public record TransactionDescriptionSuggestion(
    String description,
    UUID categoryId,
    UUID accountId,
    UUID paymentMethodId,
    UUID vehicleId,
    FuelType fuelType) {}
