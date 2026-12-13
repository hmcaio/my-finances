import { http, HttpResponse } from 'msw'
import { expect, expectNoHorizontalOverflow, mockApi, test } from './support'
import {
  seedCategories,
  seedDividendCategory,
  seedFuelCategory,
} from '../src/mocks/handlers/categories'

// F021 (settings batch) and F044 (tabs): the Settings lists at
// each viewport project (mobile 390, tablet 768, desktop 1280). Every one of these lists has only
// 1-2 data columns (excluding actions), so per the spec's 1-2-column rule none of them becomes a
// `ResponsiveTable`/cards - they stay plain tables at every size, and inline rename stays inline
// too (the table never reflows, so a mobile edit dialog would add nothing). The only thing that
// changes at any size is the add flow: a header button opens the fields in a dialog instead of the
// panel that used to sit below the table.

test.describe('settings - categories', () => {
  test('lists categories in a plain table without horizontal overflow', async ({ page }) => {
    await page.goto('/settings/categories')

    await expect(page.getByRole('tab', { name: 'Categories', selected: true })).toBeVisible()
    for (const name of ['Expense', 'Income']) {
      await expect(page.getByRole('region', { name }).getByRole('table')).toBeVisible()
    }
    await page.waitForLoadState('networkidle')

    await expectNoHorizontalOverflow(page)
  })

  test('adds through the header dialog, full screen only on mobile', async ({ page }, testInfo) => {
    const mobile = testInfo.project.name === 'mobile'
    await page.goto('/settings/categories')
    const expense = page.getByRole('region', { name: 'Expense' })
    await expect(expense.getByRole('table')).toBeVisible()
    // No form panel below the table at any size: the fields only exist inside the dialog.
    await expect(page.getByRole('button', { name: 'Add', exact: true })).toHaveCount(0)

    await expense.getByRole('button', { name: 'Add category' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByLabel('Name')).toBeVisible()
    const box = await dialog.boundingBox()
    const viewport = page.viewportSize()!
    if (mobile) {
      expect(box?.width).toBeGreaterThanOrEqual(viewport.width)
    } else {
      expect(box?.width).toBeLessThan(viewport.width)
    }
    await expectNoHorizontalOverflow(page)
  })

  test('puts the two cards side by side only where there is room', async ({ page }, testInfo) => {
    await page.goto('/settings/categories')
    const box = (name: string) => page.getByRole('region', { name }).boundingBox()
    await expect(page.getByRole('region', { name: 'Income' }).getByRole('table')).toBeVisible()

    const [expense, income] = [(await box('Expense'))!, (await box('Income'))!]

    // `md` is 900px: the desktop project only.
    if (testInfo.project.name === 'desktop') expect(income.x).toBeGreaterThan(expense.x)
    else expect(income.y).toBeGreaterThan(expense.y)
  })

  test('renames inline in the table row at every size', async ({ page }) => {
    await page.goto('/settings/categories')
    const row = page.getByRole('row', { name: /Groceries/ })
    await expect(row).toBeVisible()

    await row.getByRole('button', { name: 'Rename' }).click()

    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(row.getByRole('textbox')).toBeVisible()
    await expectNoHorizontalOverflow(page)
  })

  // Issue #117 regression: a protected row's Actions cell must be exactly as tall as an ordinary
  // row's. `CategoriesPage` renders the (hidden, inert) action buttons on every row rather than
  // omitting them on a protected one, specifically because a `td`'s `min-height` isn't reliably
  // honored by the table row-height algorithm - real content is what has to reserve real space.
  // This also covers the buttons' 44px touch-target bump (`theme.ts`'s MuiIconButton override
  // under `@media (pointer: coarse)`, F021): a size no jsdom/Vitest test can see, since jsdom
  // never matches that media query. Real touch emulation (`hasTouch`) is required to reproduce it;
  // the suite's `mobile`/`tablet` projects only set viewport width, not `hasTouch`, so this test
  // sets it itself and skips `desktop` (a real desktop pointer is `fine` even on a touch-capable
  // laptop, so forcing `hasTouch` there would test a combination no real user has).
  test.describe('protected-row height parity (pointer: coarse)', () => {
    test.use({ hasTouch: true })

    test('a protected row is the same height as an ordinary row', async ({ page }, testInfo) => {
      test.skip(testInfo.project.name === 'desktop', 'pointer is fine on desktop even with touch')
      await mockApi(page, [
        http.get('/api/categories', () =>
          HttpResponse.json([...seedCategories, seedFuelCategory, seedDividendCategory]),
        ),
      ])
      await page.goto('/settings/categories')
      const protectedRow = page.getByRole('row', { name: /Fuel/ })
      const ordinaryRow = page.getByRole('row', { name: /Groceries/ })
      await expect(protectedRow).toBeVisible()
      await expect(ordinaryRow).toBeVisible()

      const [protectedBox, ordinaryBox] = await Promise.all([
        protectedRow.boundingBox(),
        ordinaryRow.boundingBox(),
      ])

      expect(protectedBox?.height).toBeCloseTo(ordinaryBox!.height, 0)
    })
  })
})

// F044: the three read-only lists (F034/ADR 0028) share the System values tab.
test.describe('settings - system values', () => {
  test('lists the three fixed lists without horizontal overflow, no add/rename/delete', async ({
    page,
  }) => {
    await page.goto('/settings/system-values')

    for (const name of ['Payment Methods', 'Investment categories', 'Investment segments']) {
      await expect(page.getByRole('region', { name }).getByRole('table')).toBeVisible()
    }
    await page.waitForLoadState('networkidle')

    await expect(page.getByRole('button', { name: /^add/i })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Rename' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Delete' })).toHaveCount(0)
    await expectNoHorizontalOverflow(page)
  })

  test('expands a category to show its sub-categories, at every size', async ({ page }) => {
    await page.goto('/settings/system-values')
    await page.getByRole('button', { name: 'Expand Fixed Income' }).click()

    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expectNoHorizontalOverflow(page)
  })

  for (const list of ['payment-methods', 'investment-categories', 'investment-segments']) {
    test(`/settings/${list} lands on its section`, async ({ page }) => {
      // Short enough that the last section is off screen unless the page scrolls to it.
      await page.setViewportSize({ width: page.viewportSize()!.width, height: 400 })

      await page.goto(`/settings/${list}`)

      await expect(page).toHaveURL(new RegExp(`/settings/system-values#${list}$`))
      await expect(page.locator(`#${list}`)).toBeInViewport()
    })
  }
})

test.describe('settings - tabs', () => {
  test('/settings lands on Categories, and back returns to the previous tab', async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== 'mobile',
      'viewport-independent; mobile keeps the overflow check',
    )
    await page.goto('/settings')
    await expect(page).toHaveURL(/\/settings\/categories$/)

    await page.getByRole('tab', { name: 'Vehicles' }).click()
    await expect(page).toHaveURL(/\/settings\/vehicles$/)
    await page.getByRole('tab', { name: 'Preferences' }).click()
    await page.goBack()

    await expect(page.getByRole('tab', { name: 'Vehicles', selected: true })).toBeVisible()
    await expectNoHorizontalOverflow(page)
  })

  test('moves along the tabs with the keyboard', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'viewport-independent behaviour')
    await page.goto('/settings/categories')
    await page.getByRole('tab', { name: 'Categories' }).focus()

    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Enter')

    await expect(page).toHaveURL(/\/settings\/institutions$/)
    await expect(page.getByRole('tab', { name: 'Institutions' })).toBeFocused()
  })

  test('keeps the language and colour mode chosen in Preferences across a reload', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'viewport-independent behaviour')
    await page.goto('/settings/preferences')
    await page.getByRole('radio', { name: 'Português' }).check()
    await page.getByRole('radio', { name: 'Escuro' }).check()

    await page.reload()

    await expect(page.getByRole('tab', { name: 'Preferências', selected: true })).toBeVisible()
    await expect(page.getByRole('radio', { name: 'Escuro' })).toBeChecked()
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(11, 18, 32)')
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR')
  })
})

test.describe('settings - institutions', () => {
  test('lists institutions, built-in row first, without horizontal overflow', async ({ page }) => {
    await page.goto('/settings/institutions')

    await expect(page.getByRole('tab', { name: 'Institutions', selected: true })).toBeVisible()
    await expect(page.getByRole('table')).toBeVisible()
    await page.waitForLoadState('networkidle')

    await expectNoHorizontalOverflow(page)
  })

  test('adds through the header dialog, full screen only on mobile', async ({ page }, testInfo) => {
    const mobile = testInfo.project.name === 'mobile'
    await page.goto('/settings/institutions')
    await expect(page.getByRole('table')).toBeVisible()

    await page.getByRole('button', { name: 'Add institution' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByLabel('Name')).toBeVisible()
    const box = await dialog.boundingBox()
    const viewport = page.viewportSize()!
    if (mobile) {
      expect(box?.width).toBeGreaterThanOrEqual(viewport.width)
    } else {
      expect(box?.width).toBeLessThan(viewport.width)
    }
    await expectNoHorizontalOverflow(page)
  })

  // F049: deleting an institution asks first.
  test('asks before deleting an institution', async ({ page }) => {
    await page.goto('/settings/institutions')
    const row = page.getByRole('row', { name: /Nubank/ })

    await row.getByRole('button', { name: 'Delete' }).click()

    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('button', { name: 'Delete institution' })).toBeInViewport()
    await expectNoHorizontalOverflow(page)
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(row).toBeVisible()
  })

  // F034/ADR 0028: closes the same rename gap already closed for Category - the built-in row now
  // hides Rename alongside Delete (rendered-hidden, not omitted, for row-height parity).
  test('the built-in row offers neither rename nor delete, at every size', async ({ page }) => {
    await page.goto('/settings/institutions')
    const row = page.getByRole('row', { name: /No institution/ })
    await expect(row).toBeVisible()

    await expect(row.getByRole('button', { name: 'Rename' })).toHaveCount(0)
    await expect(row.getByRole('button', { name: 'Delete' })).toHaveCount(0)
    await expectNoHorizontalOverflow(page)
  })
})
