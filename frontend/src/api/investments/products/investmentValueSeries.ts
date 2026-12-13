import { apiClient } from '../../core/client'
import { unwrap } from '../../core/apiError'

/**
 * One month of a product's value series (F009 spec): raw data, nothing derived. `value` is `null`
 * before the first snapshot; `contributed` is that month's buys minus sells (cash moved, taxes
 * included); `contributedToDate` is the running total of `contributed`, counting what came before
 * the range (F049); `units` is the running buys minus sells of quantity, `null` when the product
 * has no recorded quantities. `month` is `YYYY-MM`.
 */
export interface ValueSeriesPoint {
  month: string
  value: number | null
  contributed: number
  contributedToDate: number
  units: number | null
}

export interface ProductValueSeries {
  productId: string
  points: ValueSeriesPoint[]
}

export interface ValueSeriesParams {
  /** `YYYY-MM`; defaults to eleven months before `to` on the backend. */
  from?: string
  /** `YYYY-MM`; defaults to the current month. */
  to?: string
  /** Omitted: one series per product. */
  productId?: string
}

export async function getInvestmentValueSeries(
  params: ValueSeriesParams = {},
): Promise<ProductValueSeries[]> {
  return unwrap(apiClient.get<ProductValueSeries[]>('/investments/value-series', { params }))
}

/** One month summed over every product (F046). `value` is `null` while no product has one;
 * `contributed` is the month's net contributions and `contributedToDate` the running total. */
export interface TotalSeriesPoint {
  month: string
  value: number | null
  contributed: number
  contributedToDate: number
}

/** `from` defaults to five months before `to`, `to` to the current month. */
export async function getInvestmentValueTotalSeries(
  params: Pick<ValueSeriesParams, 'from' | 'to'> = {},
): Promise<TotalSeriesPoint[]> {
  return unwrap(apiClient.get<TotalSeriesPoint[]>('/investments/value-series/total', { params }))
}
