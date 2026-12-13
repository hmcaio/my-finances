import { http, HttpResponse } from 'msw'
import type {
  ProductValueSeries,
  TotalSeriesPoint,
} from '../../api/investments/products/investmentValueSeries'

/**
 * Seed series of the seeded Bitcoin product (`iprod-btc`) over June-August 2026: no snapshot yet in
 * June (`value: null`), the buy in August as a contribution, units recorded by the buy. Exported so
 * tests can assert against it.
 */
export const seedBitcoinSeries: ProductValueSeries = {
  productId: 'iprod-btc',
  points: [
    { month: '2026-06', value: null, contributed: 0, contributedToDate: 0, units: 0 },
    { month: '2026-07', value: 800, contributed: 0, contributedToDate: 0, units: 0 },
    { month: '2026-08', value: 900, contributed: 500, contributedToDate: 500, units: 0.01 },
  ],
}

/** A series for any other product: nothing recorded (all values null, no units). */
function emptySeries(productId: string): ProductValueSeries {
  return {
    productId,
    points: seedBitcoinSeries.points.map((p) => ({
      month: p.month,
      value: null,
      contributed: 0,
      contributedToDate: 0,
      units: null,
    })),
  }
}

/** Six months summed over every product, the latest last: what the Investments tile reads. */
export const seedTotalSeries: TotalSeriesPoint[] = [
  { month: '2026-03', value: null, contributed: 0, contributedToDate: 0 },
  { month: '2026-04', value: 10200, contributed: 10000, contributedToDate: 10000 },
  { month: '2026-05', value: 10650, contributed: 400, contributedToDate: 10400 },
  { month: '2026-06', value: 11180, contributed: 600, contributedToDate: 11000 },
  { month: '2026-07', value: 11975.5, contributed: 700, contributedToDate: 11700 },
  { month: '2026-08', value: 13057.9, contributed: 700, contributedToDate: 12400 },
]

export const investmentValueSeriesHandlers = [
  http.get('/api/investments/value-series/total', () => HttpResponse.json(seedTotalSeries)),

  http.get('/api/investments/value-series', ({ request }) => {
    const productId = new URL(request.url).searchParams.get('productId')
    if (!productId) return HttpResponse.json([seedBitcoinSeries])
    return HttpResponse.json([
      productId === seedBitcoinSeries.productId ? seedBitcoinSeries : emptySeries(productId),
    ])
  }),
]
