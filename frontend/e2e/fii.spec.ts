import { expect, expectNoHorizontalOverflow, test } from './support'

// F040 / F044: on a 360px phone the top bar names the page and holds its (i) button, so the header
// row is the action alone; the h1 is drawn for screen readers only.
test.describe('fii', () => {
  test('the page header leaves the title to the top bar at 360px', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'sets its own 360px viewport')
    await page.setViewportSize({ width: 360, height: 740 })
    await page.goto('/fii')

    const title = page.getByRole('heading', { name: 'FII Portfolio', level: 1 })
    const action = page.getByRole('button', { name: 'Register dividend' })
    await expect(action).toBeVisible()
    await expect(page.getByRole('banner')).toContainText('FII Portfolio')
    await page.waitForLoadState('networkidle')

    expect((await title.boundingBox())!.width).toBe(1)
    await expect(
      page.getByRole('banner').getByRole('button', { name: 'About this page' }),
    ).toBeVisible()
    // At the end of its row, nothing off screen.
    const [actionBox, main] = await Promise.all([
      action.boundingBox(),
      page.getByRole('main').boundingBox(),
    ])
    expect(actionBox!.x + actionBox!.width).toBeLessThanOrEqual(360)
    expect(actionBox!.x + actionBox!.width).toBeGreaterThan(main!.x + main!.width - 24)
    await expectNoHorizontalOverflow(page)
  })

  // Issue #325: dividend history is scoped by the Ledger's month / range control.
  test('the dividend period control fits a 360px screen', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'sets its own 360px viewport')
    await page.setViewportSize({ width: 360, height: 740 })
    await page.goto('/fii')
    await page.getByRole('tab', { name: 'Dividends' }).click()

    const controls = [
      page.getByRole('button', { name: 'Previous dividend month' }),
      page.getByRole('group', { name: 'Dividend month' }),
      page.getByRole('button', { name: 'Next dividend month' }),
      page.getByRole('combobox', { name: 'Ticker' }),
    ]
    for (const control of controls) {
      await expect(control).toBeVisible()
      const box = (await control.boundingBox())!
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(360)
    }
    await page.waitForLoadState('networkidle')
    await expectNoHorizontalOverflow(page)

    await page.getByRole('button', { name: 'Range' }).click()
    await expect(page.getByRole('group', { name: 'From', exact: true })).toBeVisible()
    await expect(page.getByRole('group', { name: 'To', exact: true })).toBeVisible()
    await expectNoHorizontalOverflow(page)
  })

  // Issue #325: the portfolio month steps with arrows.
  test('the portfolio month navigator fits a 360px screen', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'sets its own 360px viewport')
    await page.setViewportSize({ width: 360, height: 740 })
    await page.goto('/fii')

    const controls = [
      page.getByRole('button', { name: 'Previous portfolio month' }),
      page.getByRole('group', { name: 'Month', exact: true }),
      page.getByRole('button', { name: 'Next portfolio month' }),
      page.getByRole('combobox').filter({ hasText: 'Open' }),
    ]
    for (const control of controls) {
      await expect(control).toBeVisible()
      const box = (await control.boundingBox())!
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(360)
    }
    await page.waitForLoadState('networkidle')
    await expectNoHorizontalOverflow(page)
  })

  // F046: four totals tiles, then the actual-vs-planned bars; a row's bars move under its name on
  // a phone.
  test('the tiles sit two across on a phone and four across at desktop width', async ({
    page,
  }, testInfo) => {
    await page.goto('/fii')
    const first = page.getByRole('group', { name: 'Current value' })
    const third = page.getByRole('group', { name: 'Cotas held' })
    await expect(third).toBeVisible()
    await page.waitForLoadState('networkidle')

    const [firstBox, thirdBox] = await Promise.all([first.boundingBox(), third.boundingBox()])
    if (testInfo.project.name === 'mobile') {
      expect(thirdBox!.y).toBeGreaterThan(firstBox!.y + firstBox!.height - 1)
    } else if (testInfo.project.name === 'desktop') {
      expect(Math.abs(thirdBox!.y - firstBox!.y)).toBeLessThan(2)
    }
    await expectNoHorizontalOverflow(page)
  })

  test('the comparison bars fit under each name on a phone and beside it otherwise', async ({
    page,
  }, testInfo) => {
    await page.goto('/fii')
    const row = page
      .getByRole('list', { name: 'Actual versus planned allocation' })
      .getByRole('listitem')
      .first()
    await expect(row).toBeVisible()
    await page.waitForLoadState('networkidle')

    const [name, bar] = await Promise.all([
      row.getByText('Shopping Malls').boundingBox(),
      row.getByRole('img').first().boundingBox(),
    ])
    if (testInfo.project.name === 'mobile') {
      expect(bar!.y).toBeGreaterThan(name!.y + name!.height - 1)
    } else {
      expect(bar!.x).toBeGreaterThan(name!.x + name!.width - 1)
    }
    await page.getByRole('button', { name: 'Ticker', exact: true }).click()
    await expect(row.getByText('KNRI11')).toBeVisible()
    await expectNoHorizontalOverflow(page)
  })

  test('all three tabs fit a 360px screen', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'sets its own 360px viewport')
    await page.setViewportSize({ width: 360, height: 740 })
    await page.goto('/fii')

    // None cut off, so the last one is found without scrolling.
    await page.waitForLoadState('networkidle')
    const tabs = (await page.getByRole('tablist', { name: 'FII views' }).boundingBox())!
    for (const name of ['Holdings', 'Dividends', 'Allocation plan']) {
      const box = (await page.getByRole('tab', { name }).boundingBox())!
      expect(box.x).toBeGreaterThanOrEqual(tabs.x - 1)
      expect(box.x + box.width).toBeLessThanOrEqual(tabs.x + tabs.width + 1)
    }

    for (const name of ['Holdings', 'Dividends', 'Allocation plan']) {
      await page.getByRole('tab', { name }).click()
      await expect(page.getByRole('tabpanel', { name })).toBeVisible()
      await page.waitForLoadState('networkidle')
      await expectNoHorizontalOverflow(page)
    }
  })
})
