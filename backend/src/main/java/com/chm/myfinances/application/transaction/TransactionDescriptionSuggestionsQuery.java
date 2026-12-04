package com.chm.myfinances.application.transaction;

import com.chm.myfinances.domain.transaction.TransactionDescriptionSuggestion;
import com.chm.myfinances.domain.transaction.TransactionRepository;
import java.util.List;
import org.springframework.stereotype.Service;

/**
 * The descriptions the transaction and recurring template forms suggest (F042, PRD S6.1, S6.5): the
 * latest transaction per description and category, newest first, uncapped. Read-only; the browser
 * filters and ranks the list, so no typed text reaches this query.
 */
@Service
public class TransactionDescriptionSuggestionsQuery {

  private final TransactionRepository transactionRepository;

  public TransactionDescriptionSuggestionsQuery(TransactionRepository transactionRepository) {
    this.transactionRepository = transactionRepository;
  }

  public List<TransactionDescriptionSuggestion> findAll() {
    return transactionRepository.findDescriptionSuggestions();
  }
}
