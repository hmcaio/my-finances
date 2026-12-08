import { expect, expectNoHorizontalOverflow, test } from './support'

// Issue #324: a page's intro sits behind an (i) button beside its title, not under it. Onboarding
// (first-run guidance, outside the app shell) keeps its paragraph.
const ROUTES = [
  '/ledger',
  '/fuel',
  '/accounts',
  '/budgets',
  '/recurring',
  '/investments',
  '/investments/snapshots',
  '/goals',
  '/fii',
  '/activity',
  '/reports',
]

test.describe('page info', () => {
  test('/settings/system-values keeps each list intro behind its own (i) button', async ({
    page,
  }) => {
    await page.goto('/settings/system-values')
    const info = page.getByRole('dialog', { name: 'About this page' })

    for (const name of ['Payment Methods', 'Investment categories', 'Investment segments']) {
      await page
        .getByRole('region', { name })
        .getByRole('button', { name: 'About this page' })
        .click()
      expect((await info.innerText()).trim().length).toBeGreaterThan(20)
      await page.keyboard.press('Escape')
      await expect(info).toHaveCount(0)
    }
  })

  for (const route of ROUTES) {
    test(`${route} keeps its intro behind the (i) button`, async ({ page }) => {
      await page.goto(route)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      const info = page.getByRole('dialog', { name: 'About this page' })
      await expect(info).toHaveCount(0)

      await page.getByRole('button', { name: 'About this page' }).click()

      await expect(info).toBeVisible()
      const text = (await info.innerText()).trim()
      expect(text.length).toBeGreaterThan(20)
      const box = (await info.boundingBox())!
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width)

      await page.keyboard.press('Escape')

      await expect(info).toHaveCount(0)
      // Closed, the text is nowhere on the page.
      await expect(page.getByText(text, { exact: true })).toHaveCount(0)
      // Every other route's own spec checks overflow at the project width; this one's only at 360px.
      if (route === '/investments/snapshots') {
        await page.waitForLoadState('networkidle')
        await expectNoHorizontalOverflow(page)
      }
    })
  }
})
