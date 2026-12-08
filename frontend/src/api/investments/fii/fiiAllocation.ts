import { apiClient } from '../../core/client'
import { unwrap } from '../../core/apiError'

export type FiiAllocationGroupBy = 'TICKER' | 'SEGMENT'

/** One segment or ticker on both bases (F046). A side it is missing from is `0`; the difference is
 * actual minus planned in percentage points, computed by the backend. */
export interface FiiAllocationComparisonRow {
  key: string | null
  label: string
  segmentId: string | null
  actualPercent: number
  plannedPercent: number
  differencePoints: number
}

export async function getFiiAllocationComparison(
  groupBy: FiiAllocationGroupBy,
  month?: string,
): Promise<FiiAllocationComparisonRow[]> {
  return unwrap(
    apiClient.get<FiiAllocationComparisonRow[]>('/fii/allocation/comparison', {
      params: { groupBy, month },
    }),
  )
}
