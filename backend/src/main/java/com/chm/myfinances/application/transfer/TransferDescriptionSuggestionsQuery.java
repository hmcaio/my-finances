package com.chm.myfinances.application.transfer;

import com.chm.myfinances.domain.transfer.TransferDescriptionSuggestion;
import com.chm.myfinances.domain.transfer.TransferRepository;
import java.util.List;
import org.springframework.stereotype.Service;

/**
 * The descriptions the plain transfer form suggests (F042, PRD S6.2): the latest plain transfer per
 * description, newest first, uncapped. Read-only; the browser filters and ranks the list.
 */
@Service
public class TransferDescriptionSuggestionsQuery {

  private final TransferRepository transferRepository;

  public TransferDescriptionSuggestionsQuery(TransferRepository transferRepository) {
    this.transferRepository = transferRepository;
  }

  public List<TransferDescriptionSuggestion> findAll() {
    return transferRepository.findDescriptionSuggestions();
  }
}
