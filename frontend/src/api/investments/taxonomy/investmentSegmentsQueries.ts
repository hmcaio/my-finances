import { useQuery } from '@tanstack/react-query'
import { translateSeedName } from '../../../i18n/seedNames'
import type { Translate } from '../../../i18n/translate'
import { API_KEY_ROOT, STALE_TIME } from '../../core/queryClient'
import { useNameOrder } from '../../core/useNameOrder'
import { getInvestmentSegments, type InvestmentSegment } from './investmentSegments'

export const investmentSegmentKeys = {
  all: [API_KEY_ROOT, 'investment-segments'] as const,
  list: () => [...investmentSegmentKeys.all, 'list'] as const,
}

const segmentLabel = (segment: InvestmentSegment, t: Translate) =>
  translateSeedName('investmentSegments', segment.name, t)

/** Every segment, by name. */
export function useInvestmentSegments() {
  return useQuery({
    queryKey: investmentSegmentKeys.list(),
    queryFn: getInvestmentSegments,
    staleTime: STALE_TIME.reference,
    select: useNameOrder(segmentLabel),
  })
}
