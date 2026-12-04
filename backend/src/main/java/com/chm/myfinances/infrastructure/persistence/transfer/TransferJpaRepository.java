package com.chm.myfinances.infrastructure.persistence.transfer;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/**
 * Spring Data repository for {@link TransferJpaEntity}. Not exposed outside this package.
 *
 * <p>Extends {@link JpaSpecificationExecutor} for the same reason {@code TransactionJpaRepository}
 * does - composing {@code TransferFilter}'s optional dimensions into one dynamic {@code
 * Specification}. {@link #findByAccountIdOnOrBefore} needs a hand-written JPQL query rather than a
 * derived method name, since it matches {@code accountId} against either of two columns (from/to) -
 * Spring Data's derived-query naming can't express that OR cleanly.
 */
interface TransferJpaRepository
    extends JpaRepository<TransferJpaEntity, UUID>, JpaSpecificationExecutor<TransferJpaEntity> {

  @Query(
      "select t from TransferJpaEntity t where t.date <= :asOfDate "
          + "and (t.fromAccountId = :accountId or t.toAccountId = :accountId)")
  List<TransferJpaEntity> findByAccountIdOnOrBefore(
      @Param("accountId") UUID accountId, @Param("asOfDate") LocalDate asOfDate);

  @Query("select distinct t.date from TransferJpaEntity t where t.date >= :from and t.date <= :to")
  List<LocalDate> findDistinctDatesBetween(
      @Param("from") LocalDate from, @Param("to") LocalDate to);

  boolean existsByFromAccountIdOrToAccountId(UUID fromAccountId, UUID toAccountId);

  /**
   * The latest plain transfer per folded description, newest first (F042, ADR 0030 for {@code
   * unaccent}). The fold and the grouping are restated in {@code FakeTransferRepository} and in the
   * frontend's {@code utils/descriptionSuggestions.ts}: change them together.
   */
  @Query(
      nativeQuery = true,
      value =
          """
          SELECT latest.description, latest.from_account_id AS "fromAccountId",
                 latest.to_account_id AS "toAccountId"
          FROM (
              SELECT DISTINCT ON (lower(unaccent(btrim(t.description)))) t.*
              FROM transfers t
              WHERE NOT EXISTS (
                  SELECT 1 FROM transfer_trade_lines l WHERE l.transfer_id = t.id)
              ORDER BY lower(unaccent(btrim(t.description))),
                       t.date DESC, t.created_at DESC, t.id DESC
          ) latest
          ORDER BY latest.date DESC, latest.created_at DESC, latest.id DESC
          LIMIT :limit
          """)
  List<TransferDescriptionSuggestionProjection> findDescriptionSuggestions(
      @Param("limit") int limit);
}
