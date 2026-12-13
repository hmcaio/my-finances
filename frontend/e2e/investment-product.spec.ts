import type { Page } from '@playwright/test'
import { http, HttpResponse } from 'msw'
import { accountsWithInvestmentHandler } from '../src/mocks/handlers/accounts'
import { seedOpeningPosition } from '../src/mocks/handlers/investmentOpeningPositions'
import { expect, expectNoHorizontalOverflow, mockApi, test } from './support'

// F021 (investments batch): the products list embedded in the investment account's detail page, at
// each viewport project (mobile 390, tablet 768, desktop 1280). `/accounts/acct-inv` resolves
// through the single-account endpoint, which (unlike the accounts list) is not filtered, so no
// `accountsWithInvestmentHandler` override is needed here.
test.describe('investment products (account detail)', () => {
  test('lists the products without horizontal overflow', async ({ page }) => {
    await page.goto('/accounts/acct-inv')

    await expect(page.getByRole('heading', { name: 'XP Investimentos', level: 1 })).toBeVisible()
    await expect(page.getByText('Bitcoin')).toBeVisible()
    await page.waitForLoadState('networkidle')

    await expectNoHorizontalOverflow(page)
  })

  // F049: the account page lists its open holdings in one card, the same at every size.
  test('lists the open holdings with their values, the same at every size', async ({ page }) => {
    await page.goto('/accounts/acct-inv')
    const holdings = page.getByRole('list', { name: 'Investment holdings' })

    await expect(holdings.getByRole('listitem')).toHaveCount(2)
    await expect(holdings.getByRole('link', { name: 'Tesouro Selic 2029' })).toBeVisible()
    await expect(page.getByRole('table')).toHaveCount(0)
    await expectNoHorizontalOverflow(page)
  })

  test('Add product opens through the header dialog, full screen only on mobile', async ({
    page,
  }, testInfo) => {
    const mobile = testInfo.project.name === 'mobile'
    await page.goto('/accounts/acct-inv')
    await expect(page.getByText('Bitcoin')).toBeVisible()
    // No form panel below the list at any size: the fields only exist inside the dialog.
    await expect(page.getByRole('textbox', { name: 'Product name' })).toHaveCount(0)

    await page.getByRole('button', { name: '+ Add product' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('textbox', { name: 'Product name' })).toBeVisible()
    const box = await dialog.boundingBox()
    const viewport = page.viewportSize()!
    if (mobile) {
      expect(box?.width).toBeGreaterThanOrEqual(viewport.width)
    } else {
      expect(box?.width).toBeLessThan(viewport.width)
    }
    await expectNoHorizontalOverflow(page)
  })
})

test.describe('investment product detail', () => {
  async function openProduct(page: Page, query = '') {
    await mockApi(page, [
      accountsWithInvestmentHandler,
      http.get('/api/investment-holdings/:holdingId/opening-position', () =>
        HttpResponse.json(seedOpeningPosition),
      ),
    ])
    await page.goto(`/investment-products/iprod-btc${query}`)
    await expect(page.getByRole('heading', { name: 'Bitcoin', level: 1 })).toBeVisible()
  }

  test('opens on the overview, with the tiles above the chart', async ({ page }, testInfo) => {
    const mobile = testInfo.project.name === 'mobile'
    await openProduct(page)

    await expect(page.getByRole('img', { name: 'Value over time' })).toBeVisible()
    const current = (await page.getByRole('group', { name: 'Current value' }).boundingBox())!
    const units = (await page.getByRole('group', { name: 'Units' }).boundingBox())!
    if (mobile) expect(units.y).toBeGreaterThan(current.y)
    else expect(Math.abs(units.y - current.y)).toBeLessThanOrEqual(1)

    await page.getByRole('button', { name: 'Show table' }).click()
    await expect(page.getByRole('table', { name: 'Monthly values' })).toHaveCount(mobile ? 0 : 1)
    await expect(page.getByRole('list', { name: 'Monthly values' })).toHaveCount(mobile ? 1 : 0)
    await page.waitForLoadState('networkidle')

    await expectNoHorizontalOverflow(page)
  })

  test('keeps the chosen tab across a reload', async ({ page }) => {
    await openProduct(page)

    await page.getByRole('tab', { name: 'Holdings' }).click()
    await page.reload()

    await expect(page.getByRole('tab', { name: 'Holdings', selected: true })).toBeVisible()
  })

  test('shows each holding as a card with its opening position, without overflow', async ({
    page,
  }) => {
    await openProduct(page, '?tab=holdings')

    await expect(page.getByRole('button', { name: 'Buy' })).toBeVisible()
    await expect(page.getByText('Opening position', { exact: true })).toBeVisible()
    await page.waitForLoadState('networkidle')

    await expectNoHorizontalOverflow(page)
  })

  test('shows the trades as cards on a phone, but keeps the two-column snapshot history a table', async ({
    page,
  }, testInfo) => {
    const mobile = testInfo.project.name === 'mobile'
    await openProduct(page, '?tab=trades')

    await expect(page.getByRole('table', { name: 'Trades' })).toHaveCount(mobile ? 0 : 1)
    await expect(page.getByRole('list', { name: 'Trades' })).toHaveCount(mobile ? 1 : 0)
    await expectNoHorizontalOverflow(page)

    // Only two data columns (Date, Balance): F021's 1-2-column rule keeps this a table at every
    // size - only its add form became a dialog.
    await page.getByRole('tab', { name: 'Snapshots' }).click()
    await expect(page.getByRole('table', { name: 'Snapshot history' })).toBeVisible()
    await expectNoHorizontalOverflow(page)
  })

  test('Add snapshot opens through a dialog, full screen only on mobile', async ({
    page,
  }, testInfo) => {
    const mobile = testInfo.project.name === 'mobile'
    await openProduct(page, '?tab=snapshots')
    // No form panel on the page at any size: the fields only exist inside the dialog.
    await expect(page.getByRole('group', { name: 'Snapshot date' })).toHaveCount(0)

    await page.getByRole('button', { name: 'Add snapshot' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('group', { name: 'Snapshot date' })).toBeVisible()
    const box = await dialog.boundingBox()
    const viewport = page.viewportSize()!
    if (mobile) {
      expect(box?.width).toBeGreaterThanOrEqual(viewport.width)
    } else {
      expect(box?.width).toBeLessThan(viewport.width)
    }
    await expectNoHorizontalOverflow(page)
  })

  test('the Buy dialog fits the viewport, full screen only on mobile', async ({
    page,
  }, testInfo) => {
    const mobile = testInfo.project.name === 'mobile'
    await openProduct(page, '?tab=holdings')

    await page.getByRole('button', { name: 'Buy' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('combobox', { name: 'Description' })).toHaveValue('Buy Bitcoin')
    const box = await dialog.boundingBox()
    const viewport = page.viewportSize()!
    if (mobile) {
      expect(box?.width).toBeGreaterThanOrEqual(viewport.width)
    } else {
      expect(box?.width).toBeLessThan(viewport.width)
    }
    await expectNoHorizontalOverflow(page)
    // The dialog content itself does not scroll sideways either (the trade-detail grid included).
    const overflow = await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)
    expect(overflow).toBeLessThanOrEqual(0)
  })
})
