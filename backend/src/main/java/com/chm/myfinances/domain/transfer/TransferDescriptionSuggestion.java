package com.chm.myfinances.domain.transfer;

import java.util.UUID;

/**
 * The latest plain transfer of one description (F042, PRD S6.2): the From and To accounts picking
 * that description in the transfer form may fill.
 */
public record TransferDescriptionSuggestion(
    String description, UUID fromAccountId, UUID toAccountId) {}
