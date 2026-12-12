import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { API_KEY_ROOT } from '../../core/queryClient'
import { getFiiAllocationComparison, type FiiAllocationGroupBy } from './fiiAllocation'

export const fiiAllocationKeys = {
  all: [API_KEY_ROOT, 'fii-allocation'] as const,
  comparison: (groupBy: FiiAllocationGroupBy, month: string) =>
    [...fiiAllocationKeys.all, 'comparison', groupBy, month] as const,
}

/** `month` is `YYYY-MM`. */
export function useFiiAllocationComparison(groupBy: FiiAllocationGroupBy, month: string) {
  return useQuery({
    queryKey: fiiAllocationKeys.comparison(groupBy, month),
    queryFn: () => getFiiAllocationComparison(groupBy, month),
    placeholderData: keepPreviousData,
  })
}
