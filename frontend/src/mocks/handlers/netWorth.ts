import { http, HttpResponse } from 'msw'
import type { NetWorth, NetWorthChange, NetWorthPoint } from '../../api/netWorth/netWorth'

/**
 * Seed trend: a checking balance falling with a credit card spend, then an investment snapshot.
 * Month-end dates so the same rows serve both granularities in tests. Exported so tests can assert
 * against them.
 */
export const seedNetWorthTrend: NetWorthPoint[] = [
  { date: '2026-06-30', netWorth: 1000, assets: 1000, liabilities: 0, investments: 0 },
  { date: '2026-07-31', netWorth: 900, assets: 1000, liabilities: 100, investments: 0 },
  { date: '2026-08-31', netWorth: 1700, assets: 1000, liabilities: 100, investments: 800 },
]

/** August against the end of July. */
export const seedNetWorthChange: NetWorthChange = {
  comparedTo: '2026-07-31',
  amount: 800,
  percent: 88.9,
}

const latest = seedNetWorthTrend[seedNetWorthTrend.length - 1]

export const seedNetWorth: NetWorth = { ...latest, change: seedNetWorthChange }

/** `GET /api/net-worth` with another `change`: `null` for no previous month. */
export const netWorthChangeHandler = (change: NetWorthChange | null) =>
  http.get('/api/net-worth', () => HttpResponse.json({ ...latest, change }))

/** The previous net worth was zero: an amount with no percentage. */
export const netWorthFromZeroHandler = netWorthChangeHandler({
  comparedTo: '2026-07-31',
  amount: 1700,
  percent: null,
})

export const netWorthHandlers = [
  http.get('/api/net-worth', ({ request }) => {
    const asOf = new URL(request.url).searchParams.get('asOf')
    return HttpResponse.json({ ...seedNetWorth, date: asOf ?? latest.date })
  }),
  http.get('/api/net-worth/trend', () => HttpResponse.json(seedNetWorthTrend)),
]
