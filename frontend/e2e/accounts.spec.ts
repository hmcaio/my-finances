import { accountsWithInvestmentHandler } from '../src/mocks/handlers/accounts'
import {
  expect,
  expectErrorInsideDialog,
  expectNoHorizontalOverflow,
  mockApi,
  test,
} from './support'

// F021 (accounts batch): the accounts list and the account detail route at each viewport project
// (mobile 390, tablet 768, desktop 1280).
test.describe('accounts', () => {
  test('lists the mocked accounts without horizontal overflow', async ({ page }) => {
    await page.goto('/accounts')

    await expect(page.getByRole('heading', { name: 'Accounts', level: 1 })).toBeVisible()
    await expect(page.getByText('Itau Checking')).toBeVisible()
    await page.waitForLoadState('networkidle')

    await expectNoHorizontalOverflow(page)
  })

  test('lays the accounts out as cards in groups, one column on a phone', async ({
    page,
  }, testInfo) => {
    const mobile = testInfo.project.name === 'mobile'
    await mockApi(page, [accountsWithInvestmentHandler])
    await page.goto('/accounts')
    await expect(page.getByText('Itau Checking')).toBeVisible()
    await page.waitForLoadState('networkidle')

    await expect(page.getByRole('table')).toHaveCount(0)
    const viewport = page.viewportSize()!
    for (const name of ['Cash and bank', 'Credit cards', 'Investment accounts']) {
      const section = page.getByRole('region', { name })
      const card = (await section.getByRole('listitem').first().boundingBox())!
      expect(card.x).toBeGreaterThanOrEqual(0)
      expect(card.x + card.width).toBeLessThanOrEqual(viewport.width)
      if (mobile) expect(card.width).toBeGreaterThan(viewport.width * 0.8)
      else expect(card.width).toBeLessThan(viewport.width / 2)
    }
    const totals = (await page.getByRole('group', { name: 'Totals' }).boundingBox())!
    expect(totals.x + totals.width).toBeLessThanOrEqual(viewport.width)
    await expectNoHorizontalOverflow(page)
  })

  test("opens the account from anywhere on its card, but not from the card's menu", async ({
    page,
  }) => {
    await page.goto('/accounts')
    const card = page.getByRole('listitem').filter({ hasText: 'Itau Checking' })
    await expect(card).toBeVisible()

    await card.getByRole('button', { name: 'Actions for Itau Checking' }).click()
    await expect(page.getByRole('menuitem', { name: 'Edit' })).toBeVisible()
    expect(new URL(page.url()).pathname).toBe('/accounts')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('menu')).toHaveCount(0)

    const box = (await card.boundingBox())!
    // `click` waits out the closing menu's backdrop; the point is the card's empty lower edge.
    await card.click({ position: { x: box.width / 2, y: box.height - 8 } })
    await expect(page).toHaveURL(/\/accounts\/acct-1$/)
  })

  test('adds through the header dialog, full screen only on mobile', async ({ page }, testInfo) => {
    const mobile = testInfo.project.name === 'mobile'
    await page.goto('/accounts')
    await expect(page.getByText('Itau Checking')).toBeVisible()
    // No form panel below the list at any size: the fields only exist inside the dialog.
    await expect(page.getByRole('textbox', { name: 'Name' })).toHaveCount(0)

    await page.getByRole('button', { name: 'Add account' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('textbox', { name: 'Name' })).toBeVisible()
    const box = await dialog.boundingBox()
    const viewport = page.viewportSize()!
    if (mobile) {
      expect(box?.width).toBeGreaterThanOrEqual(viewport.width)
    } else {
      expect(box?.width).toBeLessThan(viewport.width)
    }
    await expectNoHorizontalOverflow(page)
  })

  test('edits in a dialog, full screen only on mobile', async ({ page }, testInfo) => {
    const mobile = testInfo.project.name === 'mobile'
    await page.goto('/accounts')
    await expect(page.getByText('Itau Checking')).toBeVisible()

    await page.getByRole('button', { name: 'Actions for Itau Checking' }).click()
    await page.getByRole('menuitem', { name: 'Edit' }).click()

    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('textbox', { name: 'Name' })).toHaveValue('Itau Checking')
    const box = await dialog.boundingBox()
    const viewport = page.viewportSize()!
    if (mobile) {
      expect(box?.width).toBeGreaterThanOrEqual(viewport.width)
    } else {
      expect(box?.width).toBeLessThan(viewport.width)
    }
    await expectNoHorizontalOverflow(page)
  })

  // Issue #393: the long `409` text of a refused delete stays inside the confirmation.
  test('shows a refused delete inside the confirmation, within the viewport', async ({ page }) => {
    await page.goto('/accounts')
    await page.getByRole('button', { name: 'Actions for Itau Checking' }).click()
    await page.getByRole('menuitem', { name: 'Delete' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('button', { name: 'Delete account' }).click()

    await expect(dialog.getByRole('alert')).toContainText('has history')
    await expect(dialog).toBeVisible()
    await expectErrorInsideDialog(page, dialog)
  })
})

test.describe('account detail', () => {
  test('stacks the summary and the embedded ledger without horizontal overflow', async ({
    page,
  }) => {
    // The embedded ledger opens on the current month and the mocked rows are in January 2026.
    await page.clock.setFixedTime(new Date(2026, 0, 15, 12, 0))
    await page.goto('/accounts/acct-1')

    await expect(page.getByRole('heading', { name: 'Itau Checking', level: 1 })).toBeVisible()
    await expect(page.getByRole('group', { name: 'Balance', exact: true })).toBeVisible()
    await expect(page.getByRole('group', { name: 'Summary of this period' })).toBeVisible()
    await expect(page.getByText('Weekly groceries')).toBeVisible()
    await expect(page.getByText('Credit card payment')).toBeVisible()
    await page.waitForLoadState('networkidle')

    await expectNoHorizontalOverflow(page)
  })

  test('shows the embedded ledger as day rows at every size', async ({ page }) => {
    await page.clock.setFixedTime(new Date(2026, 0, 15, 12, 0))
    await page.goto('/accounts/acct-1')
    await expect(page.getByText('Weekly groceries')).toBeVisible()
    await expect(page.getByText('Credit card payment')).toBeVisible()

    await expect(page.getByRole('table')).toHaveCount(0)
    const ledger = page.getByRole('group', { name: 'Account transactions and transfers' })
    await expect(ledger.getByRole('heading', { level: 3 }).first()).toBeVisible()
    // Read-only: no row menu.
    await expect(ledger.getByRole('button')).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'View in Ledger' })).toBeVisible()
    await expectNoHorizontalOverflow(page)
  })
})
