import { http, HttpResponse } from 'msw'
import { expect, expectNoHorizontalOverflow, mockApi, test } from './support'

// The Recurring page (F021, redrawn by F045: pending block, month strip, templates table) at each
// viewport project (mobile 390, tablet 768, desktop 1280).
test.describe('recurring templates', () => {
  test('stacks the pending block, the month strip and the templates without horizontal overflow', async ({
    page,
  }) => {
    await page.goto('/recurring')

    await expect(page.getByRole('heading', { name: 'Recurring', level: 1 })).toBeAttached()
    const pending = page.getByRole('region', { name: '1 occurrence waiting' })
    const strip = page.getByRole('img', { name: /Today is day/ })
    const table = page.getByRole('table', { name: 'Recurring templates' })
    await expect(table.getByText('Rent')).toBeVisible()
    await page.waitForLoadState('networkidle')

    const [first, second, third] = await Promise.all(
      [pending, strip, table].map(async (part) => (await part.boundingBox())!),
    )
    expect(second.y).toBeGreaterThan(first.y + first.height)
    expect(third.y).toBeGreaterThan(second.y + second.height)
    await expectNoHorizontalOverflow(page)
  })

  test('wraps the month into 31, 16 or 7 columns, down to 360px', async ({ page }, testInfo) => {
    const perRow = { mobile: 7, tablet: 16, desktop: 31 }[testInfo.project.name]!
    await page.goto('/recurring')
    const days = page.getByRole('img', { name: /Today is day/ }).locator('[data-day]')
    await expect(days.first()).toBeVisible()

    const tops = await days.evaluateAll((cells) =>
      cells.map((cell) => cell.getBoundingClientRect().top),
    )
    expect(tops.filter((top) => top === tops[0])).toHaveLength(Math.min(perRow, tops.length))

    await page.setViewportSize({ width: 360, height: 740 })
    await expect(page.getByRole('columnheader')).toHaveCount(4)
    await expectNoHorizontalOverflow(page)
  })

  test('keeps a table at every width, with fewer columns when narrow', async ({
    page,
  }, testInfo) => {
    const columns = { mobile: 4, tablet: 6, desktop: 7 }[testInfo.project.name]!
    await page.goto('/recurring')
    const table = page.getByRole('table', { name: 'Recurring templates' })
    await expect(table.getByText('Rent')).toBeVisible()

    await expect(table.getByRole('columnheader')).toHaveCount(columns)
  })

  test('puts Dismiss and Confirm on their own line on a phone only', async ({ page }, testInfo) => {
    const mobile = testInfo.project.name === 'mobile'
    await page.goto('/recurring')
    const row = page.getByRole('list', { name: 'Waiting to confirm' }).getByRole('listitem')
    const title = (await row.getByText('Rent').boundingBox())!
    const confirm = (await row.getByRole('button', { name: 'Confirm occurrence' }).boundingBox())!

    if (mobile) {
      expect(confirm.y).toBeGreaterThan(title.y + title.height)
    } else {
      expect(confirm.x).toBeGreaterThan(title.x + title.width)
    }
  })

  test('adds a template through the header dialog, full screen only on mobile', async ({
    page,
  }, testInfo) => {
    const mobile = testInfo.project.name === 'mobile'
    await page.goto('/recurring')
    await expect(page.getByRole('table').getByText('Rent')).toBeVisible()
    // No form panel below the list at any size: the fields only exist inside the dialog.
    await expect(page.getByRole('spinbutton', { name: 'Amount' })).toHaveCount(0)

    await page.getByRole('button', { name: 'Add recurring' }).click()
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

  test('edits amount/day in a dialog, full screen only on mobile', async ({ page }, testInfo) => {
    const mobile = testInfo.project.name === 'mobile'
    await page.goto('/recurring')

    await page.getByRole('button', { name: 'Actions for Rent' }).click()
    await page.getByRole('menuitem', { name: 'Edit amount and day' }).click()

    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('spinbutton', { name: 'Amount' })).toHaveValue('1500')
    const width = (await dialog.boundingBox())!.width
    if (mobile) {
      expect(width).toBeGreaterThanOrEqual(page.viewportSize()!.width)
    } else {
      expect(width).toBeLessThan(page.viewportSize()!.width)
    }
    await expectNoHorizontalOverflow(page)
  })

  test('the pending-occurrence confirm dialog fits the viewport, full screen only on mobile', async ({
    page,
  }, testInfo) => {
    const mobile = testInfo.project.name === 'mobile'
    await page.goto('/recurring')

    await page.getByRole('button', { name: 'Confirm occurrence' }).click()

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

  test('shows the empty templates table, and no pending block, without overflow', async ({
    page,
  }) => {
    await mockApi(page, [
      http.get('/api/recurring-templates', () => HttpResponse.json([])),
      http.get('/api/recurring-templates/pending', () => HttpResponse.json([])),
    ])
    await page.goto('/recurring')

    await expect(page.getByText('No recurring templates yet.')).toBeVisible()
    await expect(page.getByRole('region', { name: /waiting/ })).toHaveCount(0)
    await expectNoHorizontalOverflow(page)
  })
})
