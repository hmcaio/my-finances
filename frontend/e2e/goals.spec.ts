import { http, HttpResponse } from 'msw'
import { seedGoals } from '../src/mocks/handlers/goals'
import { expect, expectNoHorizontalOverflow, mockApi, test } from './support'

// F039, F046: the goals list (cards with a ring and a projection band), a goal's page (summary, timeline chart (history and
// projection), results table and allocation editor) and the dashboard's goals card at each viewport project (mobile 390,
// tablet 768, desktop 1280): none of them may scroll sideways, and the projection results become
// cards on a phone like every other 3+ column table.
test.describe('goals', () => {
  test('the goals list has no horizontal overflow', async ({ page }) => {
    await page.goto('/goals')

    await expect(page.getByRole('heading', { name: 'Goals', level: 1 })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Car', level: 2 })).toBeVisible()
    await expect(page.getByRole('img', { name: /^Projection of / })).toHaveCount(2)
    await page.waitForLoadState('networkidle')

    await expectNoHorizontalOverflow(page)
  })

  test("a goal's page holds the allocation, the projection and the history without overflow", async ({
    page,
  }, testInfo) => {
    const mobile = testInfo.project.name === 'mobile'
    await page.goto('/goals/goal-car')

    await expect(page.getByRole('heading', { name: 'Car', level: 1 })).toBeVisible()
    await expect(page.getByRole('group', { name: 'Tesouro Selic 2029' })).toBeVisible()
    await expect(
      page.getByRole('img', {
        name: 'Value of the goal: history as of its current allocation, then three projected scenarios, against the target',
      }),
    ).toBeVisible()
    await expect(page.getByRole('table')).toHaveCount(mobile ? 0 : 1)
    await page.waitForLoadState('networkidle')

    await expectNoHorizontalOverflow(page)
  })

  test('the goal form dialog fits the viewport', async ({ page }) => {
    await page.goto('/goals')
    await page.getByRole('button', { name: 'New goal' }).click()

    await expect(page.getByRole('dialog', { name: 'New goal' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Create' })).toBeVisible()

    await expectNoHorizontalOverflow(page)
  })

  // F049: a tall form is full screen on a phone, with its actions fixed at the bottom.
  test('a tall form dialog keeps its action bar on screen', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'the fixed bar is the phone layout')
    await page.goto('/goals')
    await page.getByRole('button', { name: 'New goal' }).click()
    const dialog = page.getByRole('dialog', { name: 'New goal' })
    const create = dialog.getByRole('button', { name: 'Create' })

    await expect(create).toBeInViewport({ ratio: 1 })
    const before = (await create.boundingBox())!.y
    await dialog.getByText('Show on dashboard').scrollIntoViewIfNeeded()

    await expect(dialog.getByText('Show on dashboard')).toBeInViewport()
    await expect(create).toBeInViewport({ ratio: 1 })
    expect((await create.boundingBox())!.y).toBeCloseTo(before, 0)
  })

  // F049: the plan column is beside the progress from `md` up, under it below.
  test("a goal's headline puts the plan beside the progress only where there is room", async ({
    page,
  }, testInfo) => {
    await page.goto('/goals/goal-car')
    const hero = page.getByRole('region', { name: 'Car' })
    const have = (await hero.getByText('Have', { exact: true }).boundingBox())!
    const plan = (await hero.getByText('Planned monthly contribution').boundingBox())!

    if (testInfo.project.name === 'desktop') expect(plan.x).toBeGreaterThan(have.x + 200)
    else expect(plan.y).toBeGreaterThan(have.y + have.height)
    await expectNoHorizontalOverflow(page)
  })

  // F041: the edit form of a goal with allocations adds "Suggest from history" beside the planned
  // contribution, and the pace adds a legend entry and a table row.
  test('the edit form with "Suggest from history" fits the viewport', async ({ page }) => {
    await page.goto('/goals')
    await page.getByRole('button', { name: 'Edit Car' }).click()

    await expect(page.getByRole('dialog', { name: 'Edit goal' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Suggest from history' })).toBeVisible()

    await expectNoHorizontalOverflow(page)
  })

  // Issue #377: beside its button on a phone, the hint wrapped into a narrow column.
  test('the contribution hint spans the edit dialog on a phone', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'from `sm` up the button sits beside the field')
    await page.goto('/goals')
    await page.getByRole('button', { name: 'Edit Car' }).click()
    const dialog = page.getByRole('dialog', { name: 'Edit goal' })
    const hint = dialog.getByText(/^Fills the field with what you actually put/)
    await expect(hint).toBeVisible()

    const contentWidth = await dialog.locator('.MuiDialogContent-root').evaluate((el) => {
      const style = getComputedStyle(el)
      return el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
    })
    const hintWidth = await hint.evaluate((el) => {
      const style = getComputedStyle(el)
      const box = el.getBoundingClientRect()
      return box.width + parseFloat(style.marginLeft) + parseFloat(style.marginRight)
    })
    expect(hintWidth).toBeCloseTo(contentWidth, 0)
  })

  test("a goal's page shows the pace beside the scenarios without overflow", async ({
    page,
  }, testInfo) => {
    const mobile = testInfo.project.name === 'mobile'
    await page.goto('/goals/goal-car')

    await expect(page.getByText(/Pace \(based on history\)/)).toBeVisible()
    await expect(
      mobile
        ? page.getByRole('list', { name: 'Projection by scenario' }).getByText('Current pace')
        : page.getByRole('row', { name: /Current pace/ }),
    ).toBeVisible()
    await page.waitForLoadState('networkidle')

    await expectNoHorizontalOverflow(page)
  })

  test('the dashboard shows the goals card', async ({ page }) => {
    await page.goto('/')

    await expect(page.getByRole('region', { name: 'Goals' })).toBeVisible()
    await page.waitForLoadState('networkidle')

    await expectNoHorizontalOverflow(page)
  })

  // 834px puts two cards across, the narrowest a card's figures get beside its ring.
  test('a seven-figure target is not broken across lines', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'tablet', 'sets its own 834px viewport')
    await page.setViewportSize({ width: 834, height: 1112 })
    await mockApi(page, [
      http.get('/api/goals', () =>
        HttpResponse.json([{ ...seedGoals[0], targetAmount: 1200000 }, seedGoals[1]]),
      ),
    ])
    await page.goto('/goals')

    const amount = page.getByRole('definition').filter({ hasText: '1,200,000.00' })
    await expect(amount).toBeVisible()
    await page.waitForLoadState('networkidle')

    const oneLine = (await page
      .getByRole('definition')
      .filter({ hasText: '30,000.00' })
      .first()
      .boundingBox())!.height
    expect((await amount.boundingBox())!.height).toBeLessThan(oneLine * 1.5)
    await expectNoHorizontalOverflow(page)
  })

  test('"Show archived" sits beside "New goal"', async ({ page }) => {
    await page.goto('/goals')

    const checkbox = page.getByText('Show archived')
    const button = page.getByRole('button', { name: 'New goal' })
    await expect(button).toBeVisible()
    await page.waitForLoadState('networkidle')

    const [a, b] = await Promise.all([checkbox.boundingBox(), button.boundingBox()])
    expect(b!.x - (a!.x + a!.width)).toBeLessThan(32)
  })
})
