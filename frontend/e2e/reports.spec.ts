import { expect, expectNoHorizontalOverflow, test } from './support'

// F030, F046: the Reports page's cards and sticky Generate bar. The filter bar only appears once at
// least one report is selected - its shared filters (From/To, account, category, ...) are
// the same shape as Transactions'/Transfers' filter row, so they share `ResponsiveFilterBar`.
test.describe('reports', () => {
  test('shows the report cards and Generate action without horizontal overflow', async ({
    page,
  }) => {
    await page.goto('/reports')

    await expect(page.getByRole('heading', { name: 'Reports', level: 1 })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Generate' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Transactions & Transfers' })).toBeVisible()
    await page.waitForLoadState('networkidle')

    await expectNoHorizontalOverflow(page)
  })

  test('the filter bar only appears once a report is selected, then collapses on mobile', async ({
    page,
  }, testInfo) => {
    const mobile = testInfo.project.name === 'mobile'
    await page.goto('/reports')

    await expect(page.getByRole('group', { name: 'From' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Filters' })).toHaveCount(0)

    await page.getByRole('button', { name: 'Transactions & Transfers' }).click()

    await expect(page.getByRole('group', { name: 'From' })).toHaveCount(mobile ? 0 : 1)
    await expect(page.getByRole('button', { name: 'Filters' })).toHaveCount(mobile ? 1 : 0)
  })

  test('the Filters sheet never hides the Generate action on mobile', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'only the mobile sheet hides the filters')
    await page.goto('/reports')
    await page.getByRole('button', { name: 'Transactions & Transfers' }).click()

    await page.getByRole('button', { name: 'Filters' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('group', { name: 'From' })).toBeVisible()
    const box = await dialog.boundingBox()
    expect(box?.width).toBeGreaterThanOrEqual(page.viewportSize()!.width)

    await page.getByRole('button', { name: 'Done' }).click()
    await expect(page.getByRole('button', { name: 'Generate' })).toBeVisible()
    await expectNoHorizontalOverflow(page)
  })

  test('the Generate bar stays in view, clear of the tab bar', async ({ page }, testInfo) => {
    await page.goto('/reports')
    await page.getByRole('button', { name: 'Transactions & Transfers' }).click()
    const bar = page.getByRole('region', { name: 'Generate reports' })
    // The page is longer than a phone or a short window; the bar is on screen without scrolling.
    await page.setViewportSize({ width: page.viewportSize()!.width, height: 600 })

    await expect(bar).toBeInViewport({ ratio: 1 })
    if (testInfo.project.name === 'mobile') {
      const barBox = (await bar.boundingBox())!
      const tabs = (await page.getByRole('navigation').last().boundingBox())!
      expect(barBox.y + barBox.height).toBeLessThanOrEqual(tabs.y)
    }
    await expectNoHorizontalOverflow(page)
  })
})
