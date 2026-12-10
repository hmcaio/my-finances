import { http, HttpResponse } from 'msw'
import { seedCivicVehicle } from '../src/mocks/handlers/vehicles'
import { expect, expectNavMode, expectNoHorizontalOverflow, mockApi, test } from './support'
import type { Locator, Page, TestInfo } from '@playwright/test'

// F044 / ADR 0039: a sidebar from lg (1200), an icon rail from sm (600), a tab bar below.
const SHAPE = { desktop: 'sidebar', tablet: 'rail', mobile: 'tabbar' } as const

const shapeOf = (testInfo: TestInfo) => SHAPE[testInfo.project.name as keyof typeof SHAPE]

const nav = (page: Page) => page.getByRole('navigation', { name: 'Main' })

async function openDashboard(page: Page) {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
}

/** Makes the page long enough to scroll, whatever the mocked data fills. */
async function scrollToEndOfALongPage(page: Page) {
  await page.evaluate(() => {
    const main = document.querySelector('main')!
    main.insertAdjacentHTML('beforeend', '<div style="height:3000px"></div><p id="end">end</p>')
    window.scrollTo(0, document.body.scrollHeight)
  })
}

const scrollOffset = (page: Page) => page.evaluate(() => window.scrollY)

async function scrollToOffset(page: Page, offset: number) {
  await page.evaluate((top) => window.scrollTo(0, top), offset)
  expect(await scrollOffset(page)).toBe(offset)
}

/** A destination, clicked in whichever navigation shape is on screen. */
async function openFromNav(page: Page, name: string) {
  const inMoreSheet = page.viewportSize()!.width < 600 && name !== 'Investments'
  if (inMoreSheet) await nav(page).getByRole('button', { name: 'More' }).click()
  const scope = inMoreSheet ? page.getByRole('dialog', { name: 'More' }) : nav(page)
  await scope.getByRole('link', { name }).click()
  await expect(page.getByRole('heading', { level: 1, name })).toBeAttached()
}

/** An element on a half pixel snaps to its neighbour when the browser lands on a fractional offset. */
async function expectOnWholePixels(...locators: Locator[]) {
  for (const locator of locators) {
    await expect(locator.first()).toBeVisible()
    const tops = await locator.evaluateAll((all) => all.map((el) => el.getBoundingClientRect().y))
    expect(tops.filter((y) => !Number.isInteger(y))).toEqual([])
  }
}

test.describe('shell', () => {
  test('shows the navigation shape of the viewport', async ({ page }, testInfo) => {
    await openDashboard(page)

    await expectNavMode(page, shapeOf(testInfo))
    await expect(page.getByRole('banner')).toHaveCount(testInfo.project.name === 'mobile' ? 1 : 0)
    await page.waitForLoadState('networkidle')
    await expectNoHorizontalOverflow(page)
  })

  test('keeps the navigation in view while the page scrolls', async ({ page }, testInfo) => {
    await openDashboard(page)

    await scrollToEndOfALongPage(page)

    if (testInfo.project.name === 'mobile') {
      await expect(page.getByRole('banner')).toBeInViewport()
      // Nothing ends up under the fixed tab bar.
      const [end, bar] = await Promise.all([
        page.locator('#end').boundingBox(),
        nav(page).boundingBox(),
      ])
      expect(end!.y + end!.height).toBeLessThanOrEqual(bar!.y)
    } else {
      await expect(page.getByRole('link', { name: 'My Finances' })).toBeInViewport()
      await expect(page.getByRole('button', { name: 'Log out' })).toBeInViewport()
    }
  })

  test('opens a page from the navigation at the top, first visit and again', async ({ page }) => {
    await openDashboard(page)
    // The filler sits in <main>, which outlives the pages: none is too short to hold an offset.
    await scrollToEndOfALongPage(page)

    for (const name of ['Budgets', 'Investments', 'Budgets', 'Investments']) {
      await scrollToOffset(page, 500)
      await openFromNav(page, name)
      await expect.poll(() => scrollOffset(page)).toBe(0)
    }
  })

  test('returns to the position the page was left at on Back', async ({ page }) => {
    // Short enough that the dashboard's own content scrolls: no filler, it must survive a remount.
    await page.setViewportSize({ width: page.viewportSize()!.width, height: 400 })
    await openDashboard(page)
    await page.waitForLoadState('networkidle')
    await scrollToOffset(page, 400)
    await openFromNav(page, 'Fuel')
    await expect.poll(() => scrollOffset(page)).toBe(0)

    await page.goBack()

    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeAttached()
    await expect.poll(() => scrollOffset(page)).toBe(400)
  })

  // A chart sizes its drawing after measuring: any height it gains then moves what is below it.
  for (const { name, route } of [
    { name: 'Dashboard', route: '/' },
    { name: 'Fuel', route: '/fuel' },
  ]) {
    test(`returns to the position below a chart on Back to ${name}`, async ({ page }) => {
      await page.setViewportSize({ width: page.viewportSize()!.width, height: 400 })
      // Fill-ups for the Fuel chart to draw, and enough of them to scroll past it.
      const fills = Array.from({ length: 12 }, (_, month) => ({
        id: `fill-${month}`,
        vehicleId: seedCivicVehicle.id,
        date: `2026-${String(month + 1).padStart(2, '0')}-10`,
        fuelType: 'GASOLINA',
        amount: 200,
        liters: 36,
        pricePerLiter: 5.5,
        kmSinceLastFill: 400,
        odometer: 40000 + month * 400,
        kmPerLiter: 11,
        amountPerKm: 0.5,
        litersPerKm: 0.09,
      }))
      await mockApi(page, [
        http.get('/api/vehicles/:id/fuel-history', () => HttpResponse.json(fills)),
      ])
      await page.goto(route)
      await page.waitForLoadState('networkidle')
      const chart = page.locator('main svg[role="img"][viewBox]').first()
      const unmeasured = '0 0 640 260'
      await expect(chart).not.toHaveAttribute('viewBox', unmeasured)
      const bottom = await chart.evaluate((el) => el.getBoundingClientRect().bottom + scrollY)
      const offset = Math.round(bottom) + 20
      await scrollToOffset(page, offset)
      await openFromNav(page, 'Budgets')
      await expect.poll(() => scrollOffset(page)).toBe(0)

      await page.goBack()

      await expect(chart).not.toHaveAttribute('viewBox', unmeasured)
      expect(await scrollOffset(page)).toBe(offset)
    })
  }

  // A control that changes only the view through the URL, and the attribute it takes once it has.
  const VIEW_CHANGES = [
    {
      what: 'an Investments tab',
      route: '/investments',
      control: (page: Page) => page.getByRole('tab', { name: 'Products' }),
      taken: 'aria-selected',
    },
    {
      what: 'a Settings tab',
      route: '/settings/categories',
      control: (page: Page) => page.getByRole('tab', { name: 'Institutions' }),
      taken: 'aria-selected',
    },
    {
      what: 'a Ledger type filter',
      route: '/ledger',
      control: (page: Page) => page.getByRole('button', { name: 'Expenses' }),
      taken: 'aria-pressed',
    },
  ]

  for (const { what, route, control, taken } of VIEW_CHANGES) {
    test(`keeps the position when ${what} changes`, async ({ page }) => {
      await page.goto(route)
      await page.waitForLoadState('networkidle')
      await scrollToEndOfALongPage(page)
      const top = await control(page).evaluate((el) => el.getBoundingClientRect().y + scrollY)
      // Scrolled, with the control still clear of the phone's top bar.
      const offset = Math.max(10, Math.round(top) - 200)
      await scrollToOffset(page, offset)

      await control(page).click()

      // Rendered, not just in the address bar: the router would scroll as it renders.
      await expect(control(page)).toHaveAttribute(taken, 'true')
      expect(await scrollOffset(page)).toBe(offset)
    })
  }

  test('marks the parent of a detail page as current', async ({ page }, testInfo) => {
    const mobile = testInfo.project.name === 'mobile'
    await page.goto('/accounts/acct-1')
    if (mobile) {
      await expect(nav(page).getByRole('button', { name: 'More' })).toHaveAttribute(
        'aria-current',
        'true',
      )
      await expect(page.getByRole('banner')).toContainText('Accounts')
    } else {
      await expect(nav(page).getByRole('link', { name: 'Accounts' })).toHaveAttribute(
        'aria-current',
        'page',
      )
    }

    await page.goto('/investments/snapshots')

    await expect(nav(page).getByRole('link', { name: 'Investments' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  for (const route of ['/', '/budgets', '/accounts/acct-1']) {
    test(`offers no entry add action on ${route}`, async ({ page }) => {
      await page.goto(route)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await page.waitForLoadState('networkidle')

      await expect(page.getByRole('button', { name: /^(add|new entry)$/i })).toHaveCount(0)
    })
  }

  test("still adds an entry from the Ledger's own button", async ({ page }) => {
    await page.goto('/ledger')

    await page.getByRole('button', { name: 'New entry' }).click()

    await expect(page.getByRole('dialog')).toContainText('New entry')
  })

  test('keeps everything clear of the safe areas', async ({ page }, testInfo) => {
    const mobile = testInfo.project.name === 'mobile'
    // A phone upright (home indicator) or, wider, held sideways (notch on a side).
    const insets = mobile
      ? { top: 0, right: 0, bottom: 34, left: 0 }
      : { top: 0, right: 47, bottom: 21, left: 47 }
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets })
    const { width, height } = page.viewportSize()!
    const box = async (locator: Locator) => (await locator.boundingBox())!
    const bottomOf = async (locator: Locator) => {
      const { y, height } = await box(locator)
      return y + height
    }

    await openDashboard(page)

    // Without it a real device reports every inset as 0.
    await expect(page.locator('meta[name="viewport"]')).toHaveAttribute(
      'content',
      /viewport-fit=cover/,
    )
    if (!mobile) {
      expect((await box(nav(page))).x).toBe(insets.left)
      const main = await box(page.getByRole('main'))
      expect(main.x + main.width).toBeLessThanOrEqual(width - insets.right)
      // A short window scrolls the navigation; its end is what must clear the indicator.
      await nav(page).evaluate((el) => {
        el.scrollTop = el.scrollHeight
      })
      expect(
        await bottomOf(nav(page).getByRole('button', { name: 'Log out' })),
      ).toBeLessThanOrEqual(height - insets.bottom)
      return
    }
    const more = nav(page).getByRole('button', { name: 'More' })
    expect(await bottomOf(more)).toBeLessThanOrEqual(height - insets.bottom)

    await page.goto('/ledger')
    await page.getByRole('button', { name: 'New entry' }).click()
    const add = page.getByRole('dialog').getByRole('button', { name: 'Add', exact: true })

    await expect.poll(() => bottomOf(add)).toBeLessThanOrEqual(height - insets.bottom)
  })

  test.describe('sidebar', () => {
    test.skip(({ viewport }) => viewport!.width < 1200, 'desktop shape')

    test('groups the destinations and holds the actions at its foot', async ({ page }) => {
      await openDashboard(page)

      for (const group of ['Overview', 'Plan', 'Invest', 'Track']) {
        await expect(nav(page).getByRole('list', { name: group })).toBeVisible()
      }
      for (const name of ['Switch to Portuguese (Brazil)', 'Toggle dark mode', 'Log out']) {
        await expect(nav(page).getByRole('button', { name })).toBeInViewport()
      }
      expect((await nav(page).boundingBox())!.width).toBe(248)
    })

    test('shows every destination without scrolling at 1280x800', async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 800 })
      await openDashboard(page)

      const hidden = await nav(page).evaluate((el) => el.scrollHeight - el.clientHeight)
      expect(hidden).toBe(0)
    })

    test('puts the wordmark and every item icon on a whole pixel', async ({ page }) => {
      await openDashboard(page)

      await expectOnWholePixels(
        nav(page).getByText('My Finances'),
        nav(page).getByRole('listitem').locator('svg'),
      )
    })
  })

  test.describe('rail', () => {
    test.skip(({ viewport }) => viewport!.width < 600 || viewport!.width >= 1200, 'tablet shape')

    test('names an item on hover and on keyboard focus', async ({ page }) => {
      await openDashboard(page)
      expect((await nav(page).boundingBox())!.width).toBe(72)

      await nav(page).getByRole('link', { name: 'Accounts' }).hover()
      await expect(page.getByRole('tooltip')).toHaveText('Accounts')
      await page.mouse.move(400, 400)
      await expect(page.getByRole('tooltip')).toHaveCount(0)

      await nav(page).getByRole('link', { name: 'Accounts' }).focus()
      await page.keyboard.press('Tab')
      await expect(nav(page).getByRole('link', { name: 'Budgets' })).toBeFocused()
      // By name: the previous tooltip is still fading out.
      await expect(page.getByRole('tooltip', { name: 'Budgets' })).toBeVisible()
    })

    // Tall: the footer sits at the bottom. Short: it follows the items and the rail scrolls.
    for (const height of [1024, 768]) {
      test(`puts the footer actions on whole pixels, ${height}px high`, async ({ page }) => {
        await page.setViewportSize({ width: 768, height })
        await openDashboard(page)
        const button = (name: string | RegExp) => nav(page).getByRole('button', { name })

        await expectOnWholePixels(
          button(/Portuguese/).getByText('PT'),
          button('Toggle dark mode').locator('svg'),
          button('Log out').locator('svg'),
        )
      })
    }
  })

  test.describe('tab bar and More sheet', () => {
    test.skip(({ viewport }) => viewport!.width >= 600, 'phone shape')

    const more = (page: Page) => page.getByRole('dialog', { name: 'More' })

    test('puts the logo and the help button of the top bar on whole pixels', async ({ page }) => {
      await page.goto('/budgets')
      const bar = page.getByRole('banner')

      await expectOnWholePixels(
        bar.getByRole('link').locator('svg'),
        bar.getByRole('button', { name: 'About this page' }).locator('svg'),
      )
    })

    test('opens the rest above the tab bar and closes after navigating', async ({ page }) => {
      await openDashboard(page)
      const bar = (await nav(page).boundingBox())!
      await expect(nav(page).getByRole('link')).toHaveText(['Home', 'Ledger', 'Investments'])

      await nav(page).getByRole('button', { name: 'More' }).click()

      await expect(more(page).getByRole('link')).toHaveCount(9)
      for (const name of ['Português', /mode$/, 'Log out']) {
        await expect(more(page).getByRole('button', { name })).toBeInViewport()
      }
      // The sheet has finished sliding up when its foot meets the tab bar.
      await expect
        .poll(async () => {
          const box = (await more(page).boundingBox())!
          return Math.round(box.y + box.height)
        })
        .toBe(Math.round(bar.y))
      await expectNoHorizontalOverflow(page)

      await more(page).getByRole('link', { name: 'Budgets' }).click()

      await expect(page).toHaveURL(/\/budgets$/)
      await expect(more(page)).toHaveCount(0)
    })

    test('closes on Escape and when a tab is tapped', async ({ page }) => {
      await openDashboard(page)
      const moreButton = page.locator('[data-nav="tabbar"] button')

      await moreButton.click()
      await expect(more(page)).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(more(page)).toHaveCount(0)

      await moreButton.click()
      await expect(more(page)).toBeVisible()
      // The current page's own tab: no navigation happens, the sheet still closes.
      await page.locator('[data-nav="tabbar"] a[href="/"]').click()
      await expect(more(page)).toHaveCount(0)
    })
  })
})
