import { useQuery } from '@tanstack/react-query'
import { API_KEY_ROOT } from '../../core/queryClient'
import {
  getInvestmentValueSeries,
  getInvestmentValueTotalSeries,
  type ValueSeriesParams,
} from './investmentValueSeries'

export const investmentValueSeriesKeys = {
  all: [API_KEY_ROOT, 'investment-value-series'] as const,
  list: (params: ValueSeriesParams) => [...investmentValueSeriesKeys.all, 'list', params] as const,
  total: () => [...investmentValueSeriesKeys.all, 'total'] as const,
}

export function useInvestmentValueSeries(params: ValueSeriesParams = {}) {
  return useQuery({
    queryKey: investmentValueSeriesKeys.list(params),
    queryFn: () => getInvestmentValueSeries(params),
  })
}

/** The last six months summed over every product (the backend's default range). */
export function useInvestmentValueTotalSeries() {
  return useQuery({
    queryKey: investmentValueSeriesKeys.total(),
    queryFn: () => getInvestmentValueTotalSeries(),
  })
}
