import { http, HttpResponse } from 'msw'
import type {
  FiiAllocationComparisonRow,
  FiiAllocationGroupBy,
} from '../../api/investments/fii/fiiAllocation'

/** Actual against planned per grouping, with one segment only the plan has (Hotels). */
export const seedFiiComparison: Record<FiiAllocationGroupBy, FiiAllocationComparisonRow[]> = {
  SEGMENT: [
    {
      key: 'iseg-shoppings',
      label: 'Shoppings',
      segmentId: null,
      actualPercent: 68.57,
      plannedPercent: 55,
      differencePoints: 13.6,
    },
    {
      key: 'iseg-logistica',
      label: 'Logistica',
      segmentId: null,
      actualPercent: 31.43,
      plannedPercent: 35,
      differencePoints: -3.6,
    },
    {
      key: 'iseg-hotels',
      label: 'Hotels',
      segmentId: null,
      actualPercent: 0,
      plannedPercent: 10,
      differencePoints: -10,
    },
  ],
  TICKER: [
    {
      key: 'iprod-knri11',
      label: 'KNRI11',
      segmentId: 'iseg-shoppings',
      actualPercent: 68.57,
      plannedPercent: 55,
      differencePoints: 13.6,
    },
    {
      key: 'iprod-hglg11',
      label: 'HGLG11',
      segmentId: 'iseg-logistica',
      actualPercent: 31.43,
      plannedPercent: 45,
      differencePoints: -13.6,
    },
  ],
}

export const fiiAllocationHandlers = [
  http.get('/api/fii/allocation/comparison', ({ request }) => {
    const groupBy = new URL(request.url).searchParams.get('groupBy') as FiiAllocationGroupBy | null
    if (!groupBy) {
      return HttpResponse.json({ message: 'groupBy is required' }, { status: 400 })
    }
    return HttpResponse.json(seedFiiComparison[groupBy])
  }),
]
