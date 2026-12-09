package com.chm.myfinances.application.investmentreport;

import java.math.BigDecimal;
import java.util.UUID;

/**
 * One slice of the allocation view (F009 spec, {@code ACCOUNT} grouping added by F023, {@code
 * INSTITUTION} added by F030). For {@link AllocationGrouping#CATEGORY} the sub-category fields are
 * always {@code null}; for {@code SUBCATEGORY} they are {@code null} only for the slice of products
 * that have no sub-category; for {@code ACCOUNT} the category/sub-category fields are always {@code
 * null} and {@code accountId}/{@code accountName} are populated instead; for {@code INSTITUTION}
 * only {@code institutionId}/{@code institutionName} are populated. {@code needsSnapshot} is true
 * when any product (or, for {@code ACCOUNT}/{@code INSTITUTION}, any holding) in the group is
 * stale.
 *
 * <p>{@code percentage} is the row's share of the grouping's total and {@code percentageOfCategory}
 * ({@code SUBCATEGORY} only) its share of its category's total, both to one decimal and {@code
 * null} when the total they divide by is zero (ADR 0038).
 */
public record AllocationRow(
    UUID categoryId,
    String categoryName,
    UUID subcategoryId,
    String subcategoryName,
    UUID accountId,
    String accountName,
    UUID institutionId,
    String institutionName,
    BigDecimal totalValue,
    BigDecimal percentage,
    BigDecimal percentageOfCategory,
    boolean needsSnapshot) {

  AllocationRow withPercentages(BigDecimal percentage, BigDecimal percentageOfCategory) {
    return new AllocationRow(
        categoryId,
        categoryName,
        subcategoryId,
        subcategoryName,
        accountId,
        accountName,
        institutionId,
        institutionName,
        totalValue,
        percentage,
        percentageOfCategory,
        needsSnapshot);
  }
}
