import { delay, http, HttpResponse } from 'msw'
import { accountsWithInvestmentHandler } from '../src/mocks/handlers/accounts'
import { seedFiiComparison } from '../src/mocks/handlers/fiiAllocation'
import { seedBudgetReport } from '../src/mocks/handlers/budgets'
import { seedCivicVehicle } from '../src/mocks/handlers/vehicles'
import { currentMonth } from '../src/utils/localDate'
import { expect, expectNeverMovedUp, mockApi, test, watchTop } from './support'

// Issue #394: changing a month, vehicle or chart view must not move the content below it. Each
// loading check slows the API once the page has settled, then watches an element below the
// changed block through the whole load; the mobile, tablet and desktop projects are the three
// viewports (390x844, 768x1024, 1280x800).

/** Longer than the 150 ms gate of the loading skeleton, so the skeleton shows in between. */
const SLOW_MS = 700
const FINISHED_MS = SLOW_MS + 500

/** Delays the next answers of the endpoint, then lets the default handler answer. */
function slowable(method: 'get', url: string, slow: { on: boolean }) {
  return http[method](url, async () => {
    if (slow.on) await delay(SLOW_MS)
  })
}

test.describe('FII comparison', () => {
  test('keeps its space while a month or the grouping loads', async ({ page }) => {
    const slow = { on: false }
    await mockApi(page, [
      slowable('get', '/api/fii/portfolio', slow),
      // The same rows for either grouping: only the loading is measured, not a row count.
      http.get('/api/fii/allocation/comparison', async () => {
        if (slow.on) await delay(SLOW_MS)
        return HttpResponse.json(seedFiiComparison.SEGMENT)
      }),
    ])
    await page.goto('/fii')
    await expect(page.getByRole('list', { name: 'Actual versus planned allocation' })).toBeVisible()
    await page.waitForLoadState('networkidle')
    const below = page.getByRole('tablist', { name: 'FII views' })

    for (const [name, change] of [
      ['month', () => page.getByRole('button', { name: 'Previous portfolio month' }).click()],
      ['grouping', () => page.getByRole('button', { name: 'Ticker', exact: true }).click()],
    ] as const) {
      slow.on = true
      const watch = await watchTop(below)
      await change()
      await page.waitForTimeout(FINISHED_MS)
      expectNeverMovedUp(await watch.stop(), `the tabs below, changing the ${name}`)
      slow.on = false
    }
  })

  test('an empty comparison is at least as tall as the minimum', async ({ page }) => {
    await mockApi(page, [http.get('/api/fii/allocation/comparison', () => HttpResponse.json([]))])
    await page.goto('/fii')

    const message = page.getByText('Nothing to compare yet.')
    await expect(message).toBeVisible()
    await page.waitForLoadState('networkidle')
    // The message sits centred in a box of its own.
    expect((await message.locator('..').boundingBox())!.height).toBeGreaterThanOrEqual(160)
  })
})

test.describe('Fuel trends', () => {
  const fill = {
    id: 'fill-1',
    date: '2026-02-20',
    amount: 212.36,
    categoryId: 'cat-fuel',
    type: 'EXPENSE',
    accountId: 'acct-1',
    paymentMethodId: 'pm-1',
    recurringTemplateVersionId: null,
    description: 'Fill-up',
    additionalNotes: null,
    vehicleId: seedCivicVehicle.id,
    fuelType: 'GASOLINA_ADITIVADA',
    liters: 36,
    pricePerLiter: 5.899,
    kmSinceLastFill: 410,
    odometer: 48210,
    kmPerLiter: 11.39,
    amountPerKm: 0.52,
    litersPerKm: 0.09,
    investmentHoldingId: null,
  }

  test('keeps its space while another vehicle loads', async ({ page }) => {
    const slow = { on: false }
    await mockApi(page, [
      http.get('/api/vehicles/:id/fuel-history', async () => {
        if (slow.on) await delay(SLOW_MS)
        return HttpResponse.json([fill])
      }),
    ])
    await page.goto('/fuel')
    await expect(page.getByRole('img', { name: 'Km per liter over time' })).toBeVisible()
    await page.waitForLoadState('networkidle')
    const below = page.getByRole('region', { name: 'Fill-ups' })

    slow.on = true
    // From the trends card's top: the statistics tiles above reload with the vehicle too, and drop
    // their notes while they do (not this fix's concern).
    const watch = await watchTop(below, page.getByRole('region', { name: 'Trends' }))
    await page.getByRole('button', { name: 'Corolla' }).click()
    await page.waitForTimeout(FINISHED_MS)
    expectNeverMovedUp(await watch.stop(), 'the fill-ups below, changing the vehicle')
  })

  test('a vehicle with no fill-ups keeps the height of the chart', async ({ page }) => {
    await mockApi(page, [
      http.get('/api/vehicles/:id/fuel-history', ({ params }) =>
        HttpResponse.json(params.id === seedCivicVehicle.id ? [fill] : []),
      ),
    ])
    await page.goto('/fuel')
    const chart = page.getByRole('img', { name: 'Km per liter over time' })
    await expect(chart).toBeVisible()
    await page.waitForLoadState('networkidle')
    const drawn = (await chart.boundingBox())!.height

    await page.getByRole('button', { name: 'Corolla' }).click()
    const message = page.getByText('No data for this vehicle yet.')
    await expect(message).toBeVisible()
    const height = (await message.locator('..').boundingBox())!.height
    // The minimum is the default frame's 260.
    expect(height).toBeGreaterThanOrEqual(260)
    expect(Math.abs(height - drawn)).toBeLessThanOrEqual(1)

    // The frame is as wide as the card's content (a min-height must not stretch it, via the aspect
    // ratio, past a phone's edge) and the message sits in the middle of it.
    const panel = (await page.getByRole('tabpanel').boundingBox())!
    const frame = (await message.locator('..').boundingBox())!
    const text = (await message.boundingBox())!
    expect(frame.width).toBeCloseTo(panel.width, 0)
    expect(text.x + text.width / 2).toBeCloseTo(panel.x + panel.width / 2, 0)
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBe(0)
  })
})

test.describe('Budgets', () => {
  test('the overview stays in a month with no caps', async ({ page }) => {
    await mockApi(page, [
      http.get('/api/budgets/report', ({ request }) => {
        const month = new URL(request.url).searchParams.get('month')
        return HttpResponse.json(
          month === currentMonth()
            ? seedBudgetReport
            : {
                lines: [
                  { categoryId: 'cat-1', cap: null, actual: 0, remaining: null, overBudget: false },
                ],
                totals: { cap: 0, actual: 0, remaining: 0 },
              },
        )
      }),
    ])
    await page.goto('/budgets')
    const overview = page.getByRole('group', { name: 'Budget overview' })
    await expect(overview).toContainText('620.00')
    await page.waitForLoadState('networkidle')
    const before = (await overview.boundingBox())!

    await page.getByRole('button', { name: 'Previous month' }).click()
    await expect(page.getByText('No cap yet')).toBeVisible()

    await expect(overview).toBeVisible()
    await expect(overview).toContainText('—')
    const after = (await overview.boundingBox())!
    expect(after.y).toBeCloseTo(before.y, 0)
    expect(after.height).toBeCloseTo(before.height, 0)
  })
})

test.describe('Investments allocation', () => {
  test('keeps its space while another grouping loads for the first time', async ({ page }) => {
    const slow = { on: false }
    await mockApi(page, [
      accountsWithInvestmentHandler,
      http.get('/api/investments/allocation', async ({ request }) => {
        if (slow.on && new URL(request.url).searchParams.get('groupBy') === 'ACCOUNT') {
          await delay(SLOW_MS)
        }
      }),
    ])
    await page.goto('/investments')
    await expect(page.getByRole('img', { name: 'Allocation by category' })).toBeVisible()
    await page.waitForLoadState('networkidle')
    const below = page.getByRole('tablist', { name: 'Investments views' })

    slow.on = true
    const watch = await watchTop(below)
    await page.getByRole('button', { name: 'Account', exact: true }).click()
    await page.waitForTimeout(FINISHED_MS)
    expectNeverMovedUp(await watch.stop(), 'the tabs below, switching to the account view')
  })
})
