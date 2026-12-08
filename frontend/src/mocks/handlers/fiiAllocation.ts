import { http, HttpResponse } from 'msw'
import type {
  FiiAllocationBasis,
  FiiAllocationComparisonRow,
  FiiAllocationGroupBy,
  FiiAllocationRow,
} from '../../api/investments/fii/fiiAllocation'

const ALLOCATION_URL = '/api/fii/allocation'

/**
 * Seed rows for the four basis/groupBy combinations (F026, ADR 0023) - a fixed fixture rather
 * than derived from `seedFiiPortfolio`/the allocation plan store, so each chart's test has a
 * stable, independent fixture to assert against.
 */
export const seedFiiAllocation: Record<string, FiiAllocationRow[]> = {
  'ACTUAL:TICKER': [
    { key: 'iprod-knri11', label: 'KNRI11', percentage: 68.57, segmentId: 'iseg-shoppings' },
    { key: 'iprod-hglg11', label: 'HGLG11', percentage: 31.43, segmentId: 'iseg-logistica' },
  ],
  'ACTUAL:SEGMENT': [
    { key: 'iseg-shoppings', label: 'Shoppings', percentage: 68.57, segmentId: null },
    { key: 'iseg-logistica', label: 'Logistica', percentage: 31.43, segmentId: null },
  ],
  'PLANNED:TICKER': [
    { key: 'iprod-knri11', label: 'KNRI11', percentage: 60, segmentId: 'iseg-shoppings' },
    { key: 'iprod-hglg11', label: 'HGLG11', percentage: 40, segmentId: 'iseg-logistica' },
  ],
  'PLANNED:SEGMENT': [
    { key: 'iseg-shoppings', label: 'Shoppings', percentage: 60, segmentId: null },
    { key: 'iseg-logistica', label: 'Logistica', percentage: 40, segmentId: null },
  ],
}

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
  http.get(`${ALLOCATION_URL}/comparison`, ({ request }) => {
    const groupBy = new URL(request.url).searchParams.get('groupBy') as FiiAllocationGroupBy | null
    if (!groupBy) {
      return HttpResponse.json({ message: 'groupBy is required' }, { status: 400 })
    }
    return HttpResponse.json(seedFiiComparison[groupBy])
  }),

  http.get(ALLOCATION_URL, ({ request }) => {
    const url = new URL(request.url)
    const basis = url.searchParams.get('basis') as FiiAllocationBasis | null
    const groupBy = url.searchParams.get('groupBy') as FiiAllocationGroupBy | null
    if (!basis || !groupBy) {
      return HttpResponse.json({ message: 'basis and groupBy are required' }, { status: 400 })
    }
    return HttpResponse.json(seedFiiAllocation[`${basis}:${groupBy}`] ?? [])
  }),
]
