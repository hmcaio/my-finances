package com.chm.myfinances.application.ledger;

import com.chm.myfinances.domain.category.CategoryType;
import com.chm.myfinances.domain.transaction.Transaction;
import com.chm.myfinances.domain.transfer.Transfer;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * One row of the Ledger (F037): either a {@link Transaction} or a {@link Transfer}, exposing just
 * what the merge needs to order them. The web layer pattern-matches on the two cases to build the
 * flat response.
 */
public sealed interface LedgerEntry {

  UUID id();

  LocalDate date();

  LedgerEntryType type();

  /** The template version a transaction was confirmed from; {@code null} for any other row. */
  UUID recurringTemplateVersionId();

  /** When the row was stored; {@code null} only for an aggregate that was never persisted. */
  Instant createdAt();

  /** A transaction row: {@link LedgerEntryType#INCOME} or {@link LedgerEntryType#EXPENSE}. */
  record TransactionEntry(Transaction transaction) implements LedgerEntry {

    @Override
    public UUID id() {
      return transaction.getId();
    }

    @Override
    public UUID recurringTemplateVersionId() {
      return transaction.getRecurringTemplateVersionId();
    }

    @Override
    public LocalDate date() {
      return transaction.getDate();
    }

    @Override
    public Instant createdAt() {
      return transaction.getCreatedAt();
    }

    @Override
    public LedgerEntryType type() {
      return transaction.getType() == CategoryType.INCOME
          ? LedgerEntryType.INCOME
          : LedgerEntryType.EXPENSE;
    }
  }

  /** A transfer row. */
  record TransferEntry(Transfer transfer) implements LedgerEntry {

    @Override
    public UUID id() {
      return transfer.getId();
    }

    @Override
    public UUID recurringTemplateVersionId() {
      return null;
    }

    @Override
    public LocalDate date() {
      return transfer.getDate();
    }

    @Override
    public Instant createdAt() {
      return transfer.getCreatedAt();
    }

    @Override
    public LedgerEntryType type() {
      return LedgerEntryType.TRANSFER;
    }
  }
}
