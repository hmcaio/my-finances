import { http, HttpResponse } from 'msw'
import { seedInvestmentAccount } from '../src/mocks/handlers/accounts'
import { seedGoals } from '../src/mocks/handlers/goals'
import { seedInvestmentProducts } from '../src/mocks/handlers/investmentProducts'
import { expect, expectNoHorizontalOverflow, mockApi, test } from './support'

// Issue #391: the four sub-pages share one up link above the title. A long name wraps and the
// header holds at 360px, 390px and up.
const LONG_NAME =
  'Corretora Internacional Supercalifragilisticexpialidocious_Pneumonoultramicroscopic Investimentos Ltda'

const SUB_PAGES = [
  { name: 'account', path: '/accounts/acct-inv', parent: 'Accounts', to: '/accounts' },
  { name: 'goal', path: '/goals/goal-car', parent: 'Goals', to: '/goals' },
  {
    name: 'investment product',
    path: '/investment-products/iprod-btc',
    parent: 'Investments',
    to: '/investments?tab=products',
  },
  {
    name: 'record snapshots',
    path: '/investments/snapshots',
    parent: 'Investments',
    to: '/investments',
  },
]

test.describe('up links', () => {
  for (const { name, path, parent, to } of SUB_PAGES) {
    test(`${name}: one up link to ${to} above the title, no overflow with a long name`, async ({
      page,
    }, testInfo) => {
      await mockApi(page, [
        http.get('/api/accounts/acct-inv', () =>
          HttpResponse.json({ ...seedInvestmentAccount, name: LONG_NAME, closed: true }),
        ),
        http.get('/api/goals/goal-car', () =>
          HttpResponse.json({ ...seedGoals[0], name: LONG_NAME, status: 'ACHIEVED' }),
        ),
        http.get('/api/investment-products/iprod-btc', () =>
          HttpResponse.json({
            ...seedInvestmentProducts.find((p) => p.id === 'iprod-btc')!,
            name: LONG_NAME,
          }),
        ),
      ])
      // The phone project is 390 wide: its own run at 360 is the tightest the issue names.
      if (testInfo.project.name === 'mobile')
        await page.setViewportSize({ width: 360, height: 740 })
      await page.goto(path)

      const title = page.getByRole('heading', { level: 1 })
      await expect(title).toBeVisible()
      const link = page.getByRole('main').getByRole('link', { name: `Back to ${parent}` })
      await expect(link).toHaveCount(1)
      await expect(link).toHaveText(parent)
      await expect(link).toHaveAttribute('href', to)
      const [linkBox, titleBox] = await Promise.all([link.boundingBox(), title.boundingBox()])
      expect(linkBox!.y + linkBox!.height, 'the link sits above the title').toBeLessThanOrEqual(
        titleBox!.y,
      )
      // An account's header starts with its avatar, so the row around the title lines up, not it.
      const header =
        name === 'account' ? (await title.locator('xpath=../../..').boundingBox())! : null
      expect(linkBox!.x, 'every sub-page aligns the link with its header').toBeCloseTo(
        (header ?? titleBox!).x,
        0,
      )
      await page.waitForLoadState('networkidle')

      await expectNoHorizontalOverflow(page)
    })
  }

  test('the up link goes to the menu parent, not back through history', async ({ page }) => {
    await mockApi(page, [])
    await page.goto('/investment-products/iprod-btc')

    await page.getByRole('main').getByRole('link', { name: 'Back to Investments' }).click()

    await expect(page).toHaveURL(/\/investments\?tab=products$/)
  })
})
