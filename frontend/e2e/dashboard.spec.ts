import { http, HttpResponse } from 'msw'
import type { Page } from '@playwright/test'
import { expect, expectNoHorizontalOverflow, mockApi, test } from './support'

// The Dashboard (F045) at each viewport project (mobile 390, tablet 768, desktop 1280): the
// key-figure tiles, a widget grid of three columns from `lg` and one below, then the goals card
// (only while a goal is flagged) and the waiting occurrences, each across the whole width.
test.describe('dashboard', () => {
  const region = (page: Page, name: string) => page.getByRole('region', { name, exact: true })

  async function boxes(page: Page) {
    const box = async (name: string) => (await region(page, name).boundingBox())!
    const [tiles, netWorth, accounts, spend, budgets, allocation, waiting] = await Promise.all(
      [
        'Key figures',
        'Net worth',
        'Accounts',
        'Spend by category',
        'Budgets',
        'Investment allocation',
        'Waiting to confirm',
      ].map(box),
    )
    return { tiles, netWorth, accounts, spend, budgets, allocation, waiting }
  }

  async function open(page: Page) {
    await page.goto('/')
    await expect(region(page, 'Net worth').getByRole('img')).toBeVisible()
    await expect(region(page, 'Waiting to confirm').getByText('Rent')).toBeVisible()
    await page.waitForLoadState('networkidle')
  }

  const sameRow = (a: { y: number }, b: { y: number }) => Math.abs(a.y - b.y) < 5
  const sameHeight = (a: { height: number }, b: { height: number }) =>
    Math.abs(a.height - b.height) < 2

  test('renders every widget without horizontal overflow, down to 360px', async ({ page }) => {
    await open(page)

    await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeAttached()
    await expect(region(page, 'Goals')).toBeVisible()
    await expectNoHorizontalOverflow(page)

    await page.setViewportSize({ width: 360, height: 740 })
    await expect(page.getByRole('navigation').first()).toBeVisible()
    await expectNoHorizontalOverflow(page)
  })

  test('lays the tiles out in one row, three and two, or the net worth over pairs', async ({
    page,
  }, testInfo) => {
    await open(page)
    const tiles = region(page, 'Key figures').locator('> div > *')
    await expect(tiles).toHaveCount(5)
    const [hero, income, expense, net, waiting] = await tiles.evaluateAll((all) =>
      all.map((tile) => tile.getBoundingClientRect().toJSON() as DOMRect),
    )

    if (testInfo.project.name === 'desktop') {
      for (const tile of [income, expense, net, waiting]) expect(sameRow(hero, tile)).toBe(true)
    } else if (testInfo.project.name === 'tablet') {
      expect(sameRow(hero, expense)).toBe(true)
      expect(net.y).toBeGreaterThan(hero.y + hero.height)
      expect(sameRow(net, waiting)).toBe(true)
    } else {
      expect(hero.width).toBeGreaterThan(income.width * 1.9)
      expect(sameRow(income, expense)).toBe(true)
      expect(sameRow(net, waiting)).toBe(true)
      expect(net.y).toBeGreaterThan(income.y + income.height)
    }
  })

  test('the widget grid has three columns on desktop and one below', async ({ page }, testInfo) => {
    await open(page)
    const { tiles, netWorth, accounts, spend, budgets, allocation, waiting } = await boxes(page)
    const goals = (await region(page, 'Goals').boundingBox())!

    expect(netWorth.y).toBeGreaterThan(tiles.y + tiles.height)
    if (testInfo.project.name === 'desktop') {
      expect(sameRow(netWorth, accounts)).toBe(true)
      expect(sameHeight(netWorth, accounts), 'net worth vs accounts height').toBe(true)
      expect(netWorth.width).toBeGreaterThan(accounts.width * 1.9)
      expect(sameRow(spend, budgets)).toBe(true)
      expect(sameRow(budgets, allocation)).toBe(true)
      expect(sameHeight(spend, budgets), 'spend vs budgets height').toBe(true)
      expect(sameHeight(budgets, allocation), 'budgets vs allocation height').toBe(true)
      expect(goals.y).toBeGreaterThan(allocation.y + allocation.height)
      expect(goals.width).toBeCloseTo(tiles.width, 0)
      expect(waiting.y).toBeGreaterThan(goals.y + goals.height)
    } else {
      const stack = [netWorth, accounts, spend, budgets, allocation, goals, waiting]
      for (let i = 1; i < stack.length; i++) {
        expect(stack[i].y, `section ${i} below section ${i - 1}`).toBeGreaterThan(
          stack[i - 1].y + stack[i - 1].height - 1,
        )
      }
    }
    await expectNoHorizontalOverflow(page)
  })

  test('the net worth chart fills its card', async ({ page }) => {
    await open(page)
    const card = region(page, 'Net worth')
    const chart = card.getByRole('img')

    const [cardBox, chartBox, viewBox] = await Promise.all([
      card.boundingBox(),
      chart.boundingBox(),
      chart.getAttribute('viewBox'),
    ])
    // The svg spans the card's content box (20px padding and a 1px border each side).
    expect(chartBox!.width).toBeGreaterThan(cardBox!.width - 2 * 21 - 2)
    // 1:1 drawing: the viewBox is the pixel size, so text and strokes keep their size. A narrow
    // card keeps the chart's 280 minimum and scales down.
    expect(Number(viewBox?.split(' ')[2])).toBeCloseTo(Math.max(280, chartBox!.width), -1)
  })

  test('without a flagged goal the card is absent and leaves no blank row', async ({ page }) => {
    await mockApi(page, [http.get('/api/goals/dashboard', () => HttpResponse.json([]))])
    await open(page)

    await expect(region(page, 'Goals')).toHaveCount(0)
    const { allocation, waiting } = await boxes(page)
    // Just the page gap between the grid and the waiting (24px, 16 on a phone).
    expect(waiting.y - (allocation.y + allocation.height)).toBeLessThan(30)
    await expectNoHorizontalOverflow(page)
  })

  test('the waiting tile opens Recurring', async ({ page }) => {
    await open(page)

    await page.getByRole('link', { name: /Waiting to confirm/ }).click()

    await expect(page).toHaveURL(/\/recurring$/)
  })
})
