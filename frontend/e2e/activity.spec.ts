import { http, HttpResponse } from 'msw'
import { expect, expectNoHorizontalOverflow, mockApi, test } from './support'

/** One update whose labels and old values all have different widths, one of them unbreakable. */
const unevenChanges = http.get('/api/audit-log', () =>
  HttpResponse.json({
    content: [
      {
        id: 'audit-uneven',
        occurredAt: '2026-03-16T14:30:00Z',
        entityType: 'TRANSACTION',
        entityId: 'txn-1',
        entityLabel: 'Weekly groceries',
        action: 'UPDATE',
        origin: 'USER',
        changes: {
          amount: { from: 5, to: 1234567.89 },
          description: { from: 'A much longer earlier description of the entry', to: 'Short' },
          categoryId: { from: '0f8fad5b-d9cb-469f-a165-70867728950e', to: 'x' },
          kmSinceLastFill: { from: null, to: 10 },
        },
        requestId: 'req-uneven',
      },
    ],
    page: { size: 20, number: 0, totalElements: 1, totalPages: 1 },
  }),
)

// F025, F046: the Activity page's day cards and filter row (From/To/Entity type/Action/Origin) is the same shape as
// Transactions'/Export's filter row, so it shares `ResponsiveFilterBar` - same geometry check
// convention as `export.spec.ts`.
test.describe('activity', () => {
  test('shows the day-grouped entries without horizontal overflow', async ({ page }) => {
    await page.goto('/activity')

    await expect(page.getByRole('heading', { name: 'Activity', level: 1 })).toBeVisible()
    await expect(page.getByRole('region', { name: /March 16/ })).toBeVisible()
    await page.waitForLoadState('networkidle')

    await expectNoHorizontalOverflow(page)
  })

  test('collapses the filters behind a button on mobile, inline from tablet up', async ({
    page,
  }, testInfo) => {
    const mobile = testInfo.project.name === 'mobile'
    await page.goto('/activity')
    await expect(page.getByRole('heading', { name: 'Activity', level: 1 })).toBeVisible()

    await expect(page.getByRole('group', { name: 'From' })).toHaveCount(mobile ? 0 : 1)
    await expect(page.getByRole('button', { name: 'Filters' })).toHaveCount(mobile ? 1 : 0)
  })

  test('expanding a row to show its diff never causes horizontal overflow', async ({ page }) => {
    await page.goto('/activity')
    await page.waitForLoadState('networkidle')

    await page.getByRole('button', { name: 'Expand details' }).first().click()
    await expect(page.getByRole('list', { name: 'Changes for Transaction' })).toBeVisible()

    await expectNoHorizontalOverflow(page)
  })

  test('lines up the old values, arrows and new values of a diff', async ({ page }) => {
    await mockApi(page, [unevenChanges])
    await page.goto('/activity')
    await page.getByRole('button', { name: 'Expand details' }).click()
    const rows = page.getByRole('list', { name: 'Changes for Transaction' }).getByRole('listitem')
    await expect(rows).toHaveCount(4)

    // Per row: where the old value, the arrow and the new value start.
    const starts = await rows.evaluateAll((items) =>
      items.map((item) =>
        [...item.querySelectorAll(':scope > [data-column]')].map((cell) =>
          Math.round(cell.getBoundingClientRect().x),
        ),
      ),
    )

    expect(starts[0]).toHaveLength(3)
    for (const row of starts) expect(row).toEqual(starts[0])
    // A short amount stays whole beside long neighbours.
    const amount = rows.first().locator('[data-column="to"]')
    expect((await amount.boundingBox())!.height).toBeLessThan(30)
    await expectNoHorizontalOverflow(page)
  })
})
