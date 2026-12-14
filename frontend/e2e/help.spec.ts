import type { Page } from '@playwright/test'
import { expect, expectNoHorizontalOverflow, test } from './support'

// F047: every page behind sign-in has a "?" button that opens its article beside, over or filling
// the page by window width.
const PAGES = [
  ['/', 'Dashboard'],
  ['/ledger', 'Ledger'],
  ['/accounts', 'Accounts'],
  ['/accounts/acct-inv', 'Account page'],
  ['/budgets', 'Budgets'],
  ['/recurring', 'Recurring'],
  ['/goals', 'Goals'],
  ['/goals/goal-car', 'Goal page'],
  ['/investments', 'Investments'],
  ['/investments/snapshots', 'Record snapshots'],
  ['/investment-products/iprod-btc', 'Investment product'],
  ['/fii', 'FII portfolio'],
  ['/fuel', 'Fuel'],
  ['/reports', 'Reports'],
  ['/activity', 'Activity'],
  ['/settings', 'Categories'],
  ['/settings/categories', 'Categories'],
  ['/settings/institutions', 'Institutions'],
  ['/settings/vehicles', 'Vehicles'],
  ['/settings/system-values', 'System values'],
] as const

const panel = (page: Page) => page.locator('.MuiDrawer-paper[aria-label="Help"]')
const helpButton = (page: Page) => page.getByRole('button', { name: 'Help', exact: true })
const title = (page: Page, name: string) =>
  panel(page).getByRole('heading', { level: 2, name, exact: true })

/** Waits out the slide: the open panel ends at the window's right edge. */
async function settledBox(page: Page) {
  const { width } = page.viewportSize()!
  await expect
    .poll(async () => {
      const box = await panel(page).boundingBox()
      return box && Math.round(box.x + box.width)
    })
    .toBe(width)
  return (await panel(page).boundingBox())!
}

test.describe('help', () => {
  for (const [path, topic] of PAGES) {
    test(`${path}: "?" opens its article inside the window`, async ({ page }) => {
      await page.goto(path)
      await helpButton(page).click()

      await expect(title(page, topic)).toBeVisible()
      await expect(panel(page).locator('p').first()).toBeVisible()
      const { width } = page.viewportSize()!
      expect(Math.round((await settledBox(page)).width)).toBe(width < 600 ? width : 360)
      await page.waitForLoadState('networkidle')
      await expectNoHorizontalOverflow(page)
      // Nothing inside is wider than the panel either.
      expect(await panel(page).evaluate((paper) => paper.scrollWidth - paper.clientWidth)).toBe(0)

      await panel(page).getByRole('button', { name: 'Close help' }).click()

      await expect(panel(page)).toHaveCount(0)
    })
  }

  test('/settings/preferences: "?" opens the list of every topic', async ({ page }) => {
    await page.goto('/settings/preferences')
    await helpButton(page).click()

    await expect(title(page, 'All topics')).toBeVisible()
    await expect(panel(page).getByRole('listitem')).toHaveCount(20)
  })

  test('opens from the keyboard and gives the focus back on Escape', async ({ page }) => {
    await page.goto('/ledger')
    await helpButton(page).focus()
    await page.keyboard.press('Enter')
    await expect(title(page, 'Ledger')).toBeVisible()

    await page.keyboard.press('Escape')

    await expect(panel(page)).toHaveCount(0)
    await expect(helpButton(page)).toBeFocused()
  })

  test('covers a tablet page with a backdrop that closes it', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'tablet', 'the overlay band')
    await page.goto('/ledger')
    await helpButton(page).click()
    await expect(title(page, 'Ledger')).toBeVisible()
    await settledBox(page)

    await page.locator('.MuiBackdrop-root').click({ position: { x: 20, y: 500 } })

    await expect(panel(page)).toHaveCount(0)
  })

  test('floats over a desktop page, which still works', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'the floating band')
    await page.goto('/ledger')
    await helpButton(page).click()
    await expect(title(page, 'Ledger')).toBeVisible()
    await expect(page.locator('.MuiBackdrop-root')).toHaveCount(0)

    await page.getByRole('navigation').getByRole('link', { name: 'Budgets' }).click()

    await expect(page).toHaveURL(/\/budgets$/)
    await expect(title(page, 'Budgets')).toBeVisible()
  })

  test('docks beside a 1600px page and covers none of it', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'sets its own 1600px viewport')
    await page.setViewportSize({ width: 1600, height: 900 })
    // Its sticky save bar has to stay clear of the panel too.
    await page.goto('/investments/snapshots')
    await helpButton(page).click()
    await expect(title(page, 'Record snapshots')).toBeVisible()
    const box = await settledBox(page)

    const rightEdge = async (name: string) => {
      const target = (await page.getByRole('button', { name, exact: true }).boundingBox())!
      return target.x + target.width
    }
    await expect.poll(() => rightEdge('Save')).toBeLessThanOrEqual(box.x)
    const main = (await page.getByRole('main').boundingBox())!
    expect(main.x + main.width).toBeLessThanOrEqual(box.x)
    await expectNoHorizontalOverflow(page)

    await page.getByRole('navigation').getByRole('link', { name: 'Budgets' }).click()

    await expect(title(page, 'Budgets')).toBeVisible()
    expect(await rightEdge('Add budget')).toBeLessThanOrEqual(box.x)
  })
})
