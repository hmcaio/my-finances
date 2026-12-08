import { http, HttpResponse } from 'msw'
import { expect, expectNoHorizontalOverflow, mockApi, test } from './support'

// F021 (budgets/recurring batch): the budgets page at each viewport project (mobile 390, tablet
// 768, desktop 1280).
test.describe('budgets', () => {
  test('lists the mocked budgets and report without horizontal overflow', async ({ page }) => {
    await page.goto('/budgets')

    await expect(page.getByRole('heading', { name: 'Budgets', level: 1 })).toBeVisible()
    await expect(page.getByText('Groceries').first()).toBeVisible()
    await expect(page.getByRole('group', { name: 'Budget overview' })).toBeVisible()
    await expect(page.getByText('Over budget')).toBeVisible()
    await page.waitForLoadState('networkidle')

    await expectNoHorizontalOverflow(page)
  })

  // Issue #325: the report month steps with the Ledger's arrows.
  test('the report month arrows fit a 360px screen', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'sets its own 360px viewport')
    await page.setViewportSize({ width: 360, height: 740 })
    await page.goto('/budgets')
    await expect(page.getByText('Groceries').first()).toBeVisible()

    const month = page.getByRole('group', { name: 'Month', exact: true })
    const before = await month.locator('input').inputValue()
    await page.getByRole('button', { name: 'Previous month' }).click()
    await expect(month.locator('input')).not.toHaveValue(before)

    const next = (await page.getByRole('button', { name: 'Next month' }).boundingBox())!
    expect(next.x + next.width).toBeLessThanOrEqual(360)
    await expectNoHorizontalOverflow(page)
  })

  // F045: the lines are one list at every width; the columns follow the card's own width.
  test('shows the lines as a list, in one row each from tablet up', async ({ page }, testInfo) => {
    const mobile = testInfo.project.name === 'mobile'
    await page.goto('/budgets')
    const line = page.getByRole('list', { name: 'Budgets' }).getByRole('listitem')
    await expect(line).toHaveCount(1)
    await expect(page.getByRole('table')).toHaveCount(0)

    const name = (await line.getByText('Groceries').boundingBox())!
    const bar = (await line.getByRole('progressbar').boundingBox())!
    if (mobile) {
      expect(bar.y).toBeGreaterThan(name.y + name.height)
    } else {
      expect(bar.x).toBeGreaterThan(name.x + name.width)
    }
  })

  test('adds through the header dialog, full screen only on mobile', async ({ page }, testInfo) => {
    const mobile = testInfo.project.name === 'mobile'
    await page.goto('/budgets')
    await expect(page.getByText('Groceries').first()).toBeVisible()
    // No form panel below the list at any size: the fields only exist inside the dialog.
    await expect(page.getByRole('spinbutton', { name: 'Monthly cap' })).toHaveCount(0)

    await page.getByRole('button', { name: 'Add budget' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('spinbutton', { name: 'Monthly cap' })).toBeVisible()
    const box = await dialog.boundingBox()
    const viewport = page.viewportSize()!
    if (mobile) {
      expect(box?.width).toBeGreaterThanOrEqual(viewport.width)
    } else {
      expect(box?.width).toBeLessThan(viewport.width)
    }
    await expectNoHorizontalOverflow(page)
  })

  test('edits the cap in a dialog, full screen only on mobile', async ({ page }, testInfo) => {
    const mobile = testInfo.project.name === 'mobile'
    await page.goto('/budgets')

    await page.getByRole('button', { name: 'Edit Groceries budget' }).click()

    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('spinbutton', { name: 'Monthly cap' })).toHaveValue('500')
    const width = (await dialog.boundingBox())!.width
    if (mobile) {
      expect(width).toBeGreaterThanOrEqual(page.viewportSize()!.width)
    } else {
      expect(width).toBeLessThan(page.viewportSize()!.width)
    }
    await expectNoHorizontalOverflow(page)
  })

  test('stopping a budget opens a confirmation dialog that fits the viewport', async ({ page }) => {
    await page.goto('/budgets')

    await page.getByRole('button', { name: 'Edit Groceries budget' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Stop budget' }).click()

    await expect(page.getByText(/Past months keep the cap they had/)).toBeVisible()
    await expectNoHorizontalOverflow(page)
  })

  test('shows an empty state without overflow', async ({ page }) => {
    await mockApi(page, [
      http.get('/api/budgets', () => HttpResponse.json([])),
      http.get('/api/budgets/report', () =>
        HttpResponse.json({ lines: [], totals: { cap: 0, actual: 0, remaining: 0 } }),
      ),
    ])
    await page.goto('/budgets')

    await expect(page.getByText('No budgets yet.')).toBeVisible()
    await expectNoHorizontalOverflow(page)
  })
})
