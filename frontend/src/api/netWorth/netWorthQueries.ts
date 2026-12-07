import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { API_KEY_ROOT } from '../core/queryClient'
import { getNetWorth, getNetWorthTrend, type NetWorthTrendParams } from './netWorth'

export const netWorthKeys = {
  all: [API_KEY_ROOT, 'net-worth'] as const,
  current: () => [...netWorthKeys.all, 'current'] as const,
  trend: (params: NetWorthTrendParams) => [...netWorthKeys.all, 'trend', params] as const,
}

/** Today's net worth and its change since last month. */
export function useNetWorth() {
  return useQuery({ queryKey: netWorthKeys.current(), queryFn: () => getNetWorth() })
}

/** The net worth series; switching granularity keeps the previous series until the next arrives. */
export function useNetWorthTrend(params: NetWorthTrendParams = {}) {
  return useQuery({
    queryKey: netWorthKeys.trend(params),
    queryFn: () => getNetWorthTrend(params),
    placeholderData: keepPreviousData,
  })
}
