import { accountsWithInvestmentHandler } from '../src/mocks/handlers/accounts'
import {
  ledgerRecurringMonthHandler,
  ledgerTradeChipMonthsHandler,
} from '../src/mocks/handlers/ledger'
import {
  expect,
  expectErrorInsideDialog,
  expectNoHorizontalOverflow,
  mockApi,
  test,
} from './support'

// F037: the Ledger page at each viewport project (mobile 390, tablet 768, desktop 1280), replacing
// the former transactions.spec.ts and transfers.spec.ts. The seeded rows are all in January 2026,
// so every test opens that month explicitly instead of "this month".
const JANUARY = '/ledger?month=2026-01'

test.describe('ledger', () => {
  test('lists the mocked entries without horizontal overflow', async ({ page }) => {
    await page.goto(JANUARY)

    await expect(page.getByRole('heading', { name: 'Ledger', level: 1 })).toBeVisible()
    await expect(page.getByText('Weekly groceries')).toBeVisible()
    await expect(page.getByText('Credit card payment')).toBeVisible()
    await page.waitForLoadState('networkidle')

    await expectNoHorizontalOverflow(page)
  })

  test('lists the same day rows at every size, with no table', async ({ page }) => {
    await page.goto(JANUARY)
    await expect(page.getByText('Weekly groceries')).toBeVisible()

    const ledger = page.getByRole('group', { name: 'Ledger', exact: true })
    await expect(page.getByRole('table')).toHaveCount(0)
    await expect(ledger.getByRole('listitem')).toHaveCount(4)
    await expect(ledger.getByRole('heading', { level: 2 }).first()).toBeVisible()
  })

  test('tells income, expense and transfer apart by icon and sign', async ({ page }) => {
    await page.goto(JANUARY)
    await expect(page.getByText('Weekly groceries')).toBeVisible()

    const ledger = page.getByRole('group', { name: 'Ledger', exact: true })
    await expect(ledger.getByRole('img', { name: 'Income' })).toHaveCount(1)
    await expect(ledger.getByRole('img', { name: 'Expense' })).toHaveCount(1)
    await expect(ledger.getByRole('img', { name: 'Transfer' })).toHaveCount(2)
    await expect(ledger.getByText('+ 3,000.00', { exact: true }).last()).toBeVisible()
    await expect(ledger.getByText('− 42.50', { exact: true }).last()).toBeVisible()
    await expect(ledger.getByText('Itau Checking → Nubank Credit Card')).toBeVisible()
  })

  test('drops the payment method chip on a phone only', async ({ page }, testInfo) => {
    const mobile = testInfo.project.name === 'mobile'
    await page.goto(JANUARY)
    await expect(page.getByText('Weekly groceries')).toBeVisible()

    const chip = page
      .getByRole('listitem')
      .filter({ hasText: 'Weekly groceries' })
      .getByText('Debit Card')
    await expect(chip).toBeVisible({ visible: !mobile })
  })

  test('splits the summary side by side, stacked on a phone', async ({ page }, testInfo) => {
    const mobile = testInfo.project.name === 'mobile'
    await page.goto(JANUARY)
    await expect(page.getByText('Weekly groceries')).toBeVisible()

    const summary = page.getByRole('group', { name: 'Summary of this period' })
    const income = (await summary.getByText('Income', { exact: true }).boundingBox())!
    const expense = (await summary.getByText('Expenses', { exact: true }).boundingBox())!
    if (mobile) {
      expect(expense.y).toBeGreaterThan(income.y)
      expect(expense.x).toBe(income.x)
    } else {
      expect(expense.x).toBeGreaterThan(income.x)
      expect(expense.y).toBe(income.y)
    }
  })

  test('keeps the period controls and the summary inside the viewport', async ({ page }) => {
    await page.goto(JANUARY)
    await expect(page.getByText('Weekly groceries')).toBeVisible()

    const viewport = page.viewportSize()!
    for (const locator of [
      page.getByRole('button', { name: 'Previous month' }),
      page.getByRole('button', { name: 'Next month' }),
      page.getByRole('group', { name: 'Month', exact: true }),
      page.getByRole('group', { name: 'Summary of this period' }),
    ]) {
      const box = await locator.boundingBox()
      expect(box, 'element is rendered').not.toBeNull()
      expect(box!.x).toBeGreaterThanOrEqual(0)
      expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width)
    }
    await expectNoHorizontalOverflow(page)
  })

  test('keeps the filter row on the page and inside the viewport', async ({ page }) => {
    await page.goto(JANUARY)
    await expect(page.getByText('Weekly groceries')).toBeVisible()

    const viewport = page.viewportSize()!
    for (const locator of [
      page.getByRole('textbox', { name: 'Search' }),
      page.getByRole('group', { name: 'Type filter' }),
      page.getByRole('combobox', { name: 'Account filter' }),
      page.getByRole('combobox', { name: 'Category filter' }),
      page.getByRole('combobox', { name: 'Payment method filter' }),
    ]) {
      await expect(locator).toBeVisible()
      const box = (await locator.boundingBox())!
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(viewport.width)
    }
    await expectNoHorizontalOverflow(page)
  })

  // Issue #325: the account, category and payment-method filters take several values.
  test('keeps two selected accounts, in the URL and inside the viewport', async ({ page }) => {
    await page.goto(JANUARY)
    await expect(page.getByText('Weekly groceries')).toBeVisible()

    const filter = page.getByRole('combobox', { name: 'Account filter' })
    await filter.click()
    await page.getByRole('option', { name: 'Itau Checking' }).click()
    await page.getByRole('option', { name: 'Nubank Credit Card' }).click()
    await page.keyboard.press('Escape')

    await expect(filter).toHaveText('Account: 2 accounts')
    expect(new URL(page.url()).searchParams.getAll('account')).toEqual(['acct-1', 'acct-3'])
    await expectNoHorizontalOverflow(page)
  })

  test('the range controls and a long search fit the viewport', async ({ page }) => {
    await page.goto('/ledger?scope=range&from=2026-01-01&to=2026-01-31&q=' + 'a'.repeat(100))
    await expect(page.getByRole('group', { name: 'From', exact: true })).toBeVisible()
    await expect(page.getByRole('group', { name: 'To', exact: true })).toBeVisible()
    await page.waitForLoadState('networkidle')
    await expectNoHorizontalOverflow(page)
    await expect(page.getByRole('textbox', { name: 'Search' })).toHaveValue('a'.repeat(100))
    await expectNoHorizontalOverflow(page)
  })

  test('New entry opens a dialog, full screen only on mobile', async ({ page }, testInfo) => {
    const mobile = testInfo.project.name === 'mobile'
    await page.goto(JANUARY)
    await expect(page.getByText('Weekly groceries')).toBeVisible()
    // No inline form panel at any size: the forms only exist inside the dialogs.
    await expect(page.getByRole('spinbutton', { name: 'Amount' })).toHaveCount(0)

    await page.getByRole('button', { name: 'New entry' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('spinbutton', { name: 'Amount' })).toBeVisible()
    const box = await dialog.boundingBox()
    const viewport = page.viewportSize()!
    if (mobile) {
      expect(box?.width).toBeGreaterThanOrEqual(viewport.width)
    } else {
      expect(box?.width).toBeLessThan(viewport.width)
    }
    await expectNoHorizontalOverflow(page)
  })

  test('Edit on a transfer opens the transfer dialog prefilled at every size', async ({ page }) => {
    await page.goto(JANUARY)
    await expect(page.getByText('Credit card payment')).toBeVisible()

    await page.getByRole('button', { name: 'Actions for Credit card payment' }).click()
    await page.getByRole('menuitem', { name: 'Edit' }).click()

    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('combobox', { name: 'Description' })).toHaveValue(
      'Credit card payment',
    )
    await expectNoHorizontalOverflow(page)
  })

  test('shows the recurring section at every size and collapses it', async ({ page }) => {
    await mockApi(page, [ledgerRecurringMonthHandler])
    await page.goto('/ledger?month=2026-02')

    const section = page.getByRole('region', { name: 'Recurring' })
    await expect(section.getByRole('listitem')).toHaveCount(4)
    await expect(section.getByRole('button', { name: 'Confirm occurrence' })).toBeVisible()
    await expect(section.getByRole('button', { name: 'Actions for Rent' })).toBeVisible()
    await page.waitForLoadState('networkidle')
    await expectNoHorizontalOverflow(page)

    const toggle = section.getByRole('button', { name: 'Recurring' })
    await toggle.click()

    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(section.getByRole('listitem')).toHaveCount(0)
    await expect(section.getByText('1 of 4 confirmed: − 1,525.00')).toBeVisible()
  })

  test('the trade-confirmation dialog fits the viewport', async ({ page }) => {
    // The investment account is normally kept out of the pickers; this test needs it.
    await mockApi(page, [accountsWithInvestmentHandler])
    await page.goto(JANUARY)
    await expect(page.getByText('Credit card payment')).toBeVisible()

    await page.getByRole('button', { name: 'New entry' }).click()
    const dialog = page.getByRole('dialog')
    await dialog
      .getByRole('group', { name: 'Entry type' })
      .getByRole('button', { name: 'Transfer' })
      .click()
    await dialog.getByRole('button', { name: 'Trade confirmation' }).click()
    await dialog.getByRole('combobox', { name: 'Cash Account' }).click()
    await page.getByRole('option', { name: 'Itau Checking' }).click()
    await dialog.getByRole('combobox', { name: 'Investment Account' }).click()
    await page.getByRole('option', { name: 'XP Investimentos' }).click()
    await dialog.getByRole('combobox', { name: 'Product' }).click()
    await page.getByRole('option', { name: 'Bitcoin' }).click()

    await expect(dialog.getByRole('spinbutton', { name: 'Quantity' })).toBeVisible()
    await expectNoHorizontalOverflow(page)
    const overflow = await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)
    expect(overflow).toBeLessThanOrEqual(0)
  })

  test('the New entry dialog keeps the type toggle and its three buttons inside the viewport', async ({
    page,
  }) => {
    await page.goto(JANUARY)
    await expect(page.getByText('Weekly groceries')).toBeVisible()

    await page.getByRole('button', { name: 'New entry' }).click()
    const dialog = page.getByRole('dialog')
    const viewport = page.viewportSize()!
    for (const type of ['Expense', 'Income', 'Transfer']) {
      await dialog
        .getByRole('group', { name: 'Entry type' })
        .getByRole('button', { name: type })
        .click()
      for (const name of ['Cancel', 'Add and new', 'Add']) {
        const box = await dialog.getByRole('button', { name, exact: true }).boundingBox()
        expect(box, `${name} on ${type} is rendered`).not.toBeNull()
        expect(box!.x).toBeGreaterThanOrEqual(0)
        expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width)
        expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height)
      }
      await expectNoHorizontalOverflow(page)
    }
  })

  test('a trade chip makes no other row taller', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'issue #324 is the full-width desktop list')
    await mockApi(page, [accountsWithInvestmentHandler, ledgerTradeChipMonthsHandler])
    const rowsOf = async (month: string) => {
      await page.goto(`/ledger?month=${month}`)
      await expect(page.getByText('Groceries', { exact: true }).first()).toBeVisible()
      // The account, category and product names arrive in later responses.
      await page.waitForLoadState('networkidle')
      return page
        .getByRole('group', { name: 'Ledger', exact: true })
        .getByRole('listitem')
        .evaluateAll((rows) =>
          rows.map((row) => ({
            hasChip: row.textContent!.includes('Buy Bitcoin'),
            height: Math.round(row.getBoundingClientRect().height),
          })),
        )
    }

    const plain = await rowsOf('2026-02')
    const withTrade = await rowsOf('2026-03')
    expect(plain.map((r) => r.hasChip)).toEqual([false, false])
    expect(withTrade.map((r) => r.hasChip)).toEqual([true, false, false])
    // A first row has no divider above it, so rows differ by that one pixel.
    const tallestPlain = Math.max(...plain.map((r) => r.height))
    for (const row of withTrade.filter((r) => !r.hasChip)) {
      expect(row.height, 'height of a row without a chip').toBeLessThanOrEqual(tallestPlain)
    }
  })

  test('shows an empty state without overflow', async ({ page }) => {
    await page.goto('/ledger?month=2020-01')

    await expect(page.getByText('No transactions or transfers found.')).toBeVisible()
    await expectNoHorizontalOverflow(page)
  })

  test('the old Transfers URL redirects to the Ledger filtered to transfers', async ({ page }) => {
    await page.goto('/transfers?month=2026-01')

    await expect(page.getByRole('heading', { name: 'Ledger', level: 1 })).toBeVisible()
    expect(new URL(page.url()).pathname).toBe('/ledger')
    expect(new URL(page.url()).searchParams.get('type')).toBe('transfer')
    await expect(page.getByText('Credit card payment')).toBeVisible()
    await expect(page.getByText('Weekly groceries')).toHaveCount(0)
  })

  // Issue #393: a failed confirmation used to leave its error behind the dialog or off screen.
  test('shows a failed delete inside the confirmation, within the viewport', async ({ page }) => {
    await page.route(
      (url) => url.pathname.startsWith('/api/transactions/'),
      (route) => (route.request().method() === 'DELETE' ? route.abort() : route.fallback()),
    )
    await page.goto(JANUARY)
    await page.getByRole('button', { name: 'Actions for Weekly groceries' }).click()
    await page.getByRole('menuitem', { name: 'Delete' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('button', { name: 'Delete transaction' }).click()

    await expect(dialog.getByRole('alert')).toHaveText(/Network error/)
    await expect(dialog).toBeVisible()
    await expectErrorInsideDialog(page, dialog)

    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(dialog).toBeHidden()
    await expect(page.getByText('Network error')).toHaveCount(0)
  })

  // A browser that goes offline (devtools "Offline" fires `offline`) must still send the delete, so
  // it fails inside the confirmation instead of waiting unseen for the connection. The API is mocked,
  // so the request is aborted as the network would.
  test('shows a delete made while offline inside the confirmation', async ({ page }) => {
    await page.route(
      (url) => url.pathname.startsWith('/api/transactions/'),
      (route) => (route.request().method() === 'DELETE' ? route.abort() : route.fallback()),
    )
    await page.goto(JANUARY)
    await page.getByRole('button', { name: 'Actions for Weekly groceries' }).click()
    await page.getByRole('menuitem', { name: 'Delete' }).click()
    const dialog = page.getByRole('dialog')
    await page.evaluate(() => window.dispatchEvent(new Event('offline')))
    await dialog.getByRole('button', { name: 'Delete transaction' }).click()

    await expect(dialog.getByRole('alert')).toHaveText(/Network error/)
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeEnabled()
  })

  test('fits a 360px screen', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'sets its own 360px viewport')
    await page.setViewportSize({ width: 360, height: 740 })
    await page.goto(JANUARY)
    await expect(page.getByText('Weekly groceries')).toBeVisible()
    await page.waitForLoadState('networkidle')

    await expectNoHorizontalOverflow(page)
    const summary = await page.getByRole('group', { name: 'Summary of this period' }).boundingBox()
    expect(summary!.x + summary!.width).toBeLessThanOrEqual(360)
  })
})
