import { http, HttpResponse } from 'msw'
import { seedCivicVehicle } from '../src/mocks/handlers/vehicles'
import { expect, expectNoHorizontalOverflow, mockApi, test } from './support'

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

// F046: the Fuel page's vehicle chips, statistics tiles, trend tabs and fill-ups at each viewport
// project (mobile 390, tablet 768, desktop 1280): none of them may scroll sideways.
test.describe('fuel', () => {
  test('the tiles, chart and fill-ups fit the viewport', async ({ page }, testInfo) => {
    await mockApi(page, [
      http.get('/api/vehicles/:id/fuel-history', () => HttpResponse.json([fill])),
    ])
    await page.goto('/fuel')

    await expect(page.getByRole('group', { name: 'Km per liter' })).toContainText('11.43')
    await expect(page.getByRole('img', { name: 'Km per liter over time' })).toBeVisible()
    await expect(page.getByRole('table')).toHaveCount(testInfo.project.name === 'mobile' ? 0 : 1)
    await page.waitForLoadState('networkidle')
    await expectNoHorizontalOverflow(page)

    await page.getByRole('tab', { name: 'Price/L' }).click()
    await expect(page.getByRole('img', { name: 'Price per liter by fuel type' })).toBeVisible()
    await expectNoHorizontalOverflow(page)
  })

  // pt-BR has the longest field label ("Km Desde o Último Abastecimento"): it wraps, not the value.
  test('a fill-up card keeps each value on one line on a 360px screen', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'sets its own 360px viewport')
    await page.setViewportSize({ width: 360, height: 740 })
    await page.addInitScript(() => localStorage.setItem('my-finances:locale', 'pt-BR'))
    await mockApi(page, [
      http.get('/api/vehicles/:id/fuel-history', () => HttpResponse.json([fill])),
    ])
    await page.goto('/fuel')

    const odometer = page.getByRole('definition').filter({ hasText: '48.210' })
    await expect(odometer).toBeVisible()
    await page.waitForLoadState('networkidle')

    // One body2 line is 20px.
    for (const value of ['48.210', '212,36', '36,000']) {
      const box = await page.getByRole('definition').filter({ hasText: value }).boundingBox()
      expect(box!.height, value).toBeLessThan(30)
    }
    await expectNoHorizontalOverflow(page)
  })
})
