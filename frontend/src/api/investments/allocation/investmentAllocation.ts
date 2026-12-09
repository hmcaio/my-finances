import { apiClient } from '../../core/client'
import { unwrap } from '../../core/apiError'

export type AllocationGrouping = 'CATEGORY' | 'SUBCATEGORY' | 'ACCOUNT' | 'INSTITUTION'

/**
 * One slice of the allocation view (PRD S6.6, F009; `ACCOUNT` grouping added by F023;
 * `INSTITUTION` added by F030's Investment allocation report): the latest snapshot per product
 * (or, for `ACCOUNT`/`INSTITUTION`, per holding), summed per group. With `CATEGORY` grouping the
 * sub-category fields are always `null`; with `SUBCATEGORY` they are `null` only for the slice of
 * products that have no sub-category; with `ACCOUNT` the category/sub-category fields are always
 * `null` and `accountId`/`accountName` are populated instead; with `INSTITUTION` only
 * `institutionId`/`institutionName` are populated. `needsSnapshot` is true when any product (or,
 * for `ACCOUNT`/`INSTITUTION`, any holding) in the slice has a trade newer than its latest
 * snapshot.
 */
export interface AllocationRow {
  categoryId: string | null
  categoryName: string | null
  subcategoryId: string | null
  subcategoryName: string | null
  accountId: string | null
  accountName: string | null
  institutionId: string | null
  institutionName: string | null
  totalValue: number
  /** Share of `totals.totalValue`, to one decimal; `null` when that total is zero. */
  percentage: number | null
  /** `SUBCATEGORY` only: share of the row's category; `null` also when that category is worth 0. */
  percentageOfCategory: number | null
  needsSnapshot: boolean
}

/** Sums over the returned rows (ADR 0038): computed by the backend, never here. */
export interface InvestmentAllocationTotals {
  totalValue: number
}

export interface InvestmentAllocation {
  rows: AllocationRow[]
  totals: InvestmentAllocationTotals
}

export interface AllocationParams {
  /** `YYYY-MM-DD`; defaults to today on the backend. */
  asOf?: string
  /** Defaults to `CATEGORY` on the backend. */
  groupBy?: AllocationGrouping
}

export async function getInvestmentAllocation(
  params: AllocationParams = {},
): Promise<InvestmentAllocation> {
  return unwrap(apiClient.get<InvestmentAllocation>('/investments/allocation', { params }))
}
