package com.chm.myfinances.application.transaction;

import com.chm.myfinances.domain.transaction.TransactionDescriptionSuggestion;
import com.chm.myfinances.domain.transaction.TransactionRepository;
import java.util.List;
import org.springframework.stereotype.Service;

/**
 * The descriptions the transaction and recurring template forms suggest (F042, PRD S6.1, S6.5): the
 * latest transaction per description and category, newest first, at most {@link #MAX_SUGGESTIONS}.
 * Read-only; the browser filters and ranks the list, so no typed text reaches this query.
 */
@Service
public class TransactionDescriptionSuggestionsQuery {

  /**
   * Bounds the response, which every save refetches: a description not used among the 1,000 newest
   * is dropped rather than letting unique descriptions grow the list with the history.
   */
  public static final int MAX_SUGGESTIONS = 1000;

  private final TransactionRepository transactionRepository;

  public TransactionDescriptionSuggestionsQuery(TransactionRepository transactionRepository) {
    this.transactionRepository = transactionRepository;
  }

  public List<TransactionDescriptionSuggestion> findAll() {
    return transactionRepository.findDescriptionSuggestions(MAX_SUGGESTIONS);
  }
}
