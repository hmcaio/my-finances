import { expect, expectNoHorizontalOverflow, test } from './support'

// F040, F049: the snapshot sheet. Its rows are grouped by account, each with a balance input a
// thumb can reach at 360px.
test.describe('investment snapshot sheet', () => {
  test('renders the rows as cards with a reachable balance input per card at 360px', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'sets its own 360px viewport')
    await page.setViewportSize({ width: 360, height: 740 })
    await page.goto('/investments/snapshots')

    const cards = page.getByRole('listitem').filter({ has: page.getByRole('spinbutton') })
    await expect(cards).toHaveCount(2)
    await expect(page.getByRole('table')).toHaveCount(0)
    await page.waitForLoadState('networkidle')

    for (let i = 0; i < 2; i++) {
      const card = cards.nth(i)
      const input = card.getByRole('spinbutton')
      await expect(input).toBeVisible()
      const [cardBox, inputBox] = await Promise.all([card.boundingBox(), input.boundingBox()])
      expect(inputBox!.x, 'input starts inside the card').toBeGreaterThanOrEqual(cardBox!.x)
      expect(inputBox!.x + inputBox!.width, 'input ends inside the card').toBeLessThanOrEqual(
        cardBox!.x + cardBox!.width,
      )
      expect(inputBox!.x + inputBox!.width).toBeLessThanOrEqual(360)
      expect(inputBox!.height, 'a touch-sized input').toBeGreaterThanOrEqual(36)
    }
    await cards.nth(0).getByRole('spinbutton').fill('950')
    await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeEnabled()
    await expectNoHorizontalOverflow(page)
  })

  // F049: the save bar stays in view, above the phone's tab bar, however long the sheet is.
  test('keeps the save bar in view above the tab bar', async ({ page }, testInfo) => {
    // Short enough that the sheet is longer than the screen.
    await page.setViewportSize({ width: page.viewportSize()!.width, height: 420 })
    await page.goto('/investments/snapshots')
    const bar = page.getByRole('region', { name: 'Save the sheet' })
    await expect(bar).toBeVisible()
    await page.waitForLoadState('networkidle')

    await expect(bar).toBeInViewport({ ratio: 1 })
    const barBox = (await bar.boundingBox())!
    if (testInfo.project.name === 'mobile') {
      const tabBar = (await page.locator('[data-nav="tabbar"]').boundingBox())!
      expect(barBox.y + barBox.height).toBeLessThanOrEqual(tabBar.y)
    }
    await expectNoHorizontalOverflow(page)
  })
})
