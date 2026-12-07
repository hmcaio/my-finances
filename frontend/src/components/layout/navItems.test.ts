import { describe, expect, it } from 'vitest'
import { activeNavItem, NAV_GROUPS, NAV_ITEMS } from './navItems'

describe('navItems', () => {
  it('groups the destinations in sidebar order, Settings last', () => {
    expect(NAV_GROUPS).toEqual([
      { key: 'overview', labelKey: 'nav.group.overview' },
      { key: 'plan', labelKey: 'nav.group.plan' },
      { key: 'invest', labelKey: 'nav.group.invest' },
      { key: 'track', labelKey: 'nav.group.track' },
      { key: 'settings' },
    ])
    const byGroup = NAV_GROUPS.map((group) =>
      NAV_ITEMS.filter((item) => item.group === group.key).map((item) => item.path),
    )
    expect(byGroup).toEqual([
      ['/', '/ledger'],
      ['/accounts', '/budgets', '/recurring', '/goals'],
      ['/investments', '/fii'],
      ['/fuel', '/reports', '/activity'],
      ['/settings'],
    ])
    expect(byGroup.flat()).toEqual(NAV_ITEMS.map((item) => item.path))
  })

  it.each([
    ['/', 'dashboard'],
    ['/ledger?month=2026-03', 'ledger'],
    ['/accounts', 'accounts'],
    ['/accounts/42', 'accounts'],
    ['/investments/snapshots', 'investments'],
    ['/investment-products/7', 'investments'],
    ['/goals/3', 'goals'],
    ['/fii', 'fii'],
    ['/settings/vehicles', 'settings'],
    ['/settings/system-values#payment-methods', 'settings'],
  ])('marks the item of %s as active: %s', (path, key) => {
    expect(activeNavItem(path)?.key).toBe(key)
  })

  it.each(['/nowhere', '/accountsarchive', '/login'])('has no active item for %s', (path) => {
    expect(activeNavItem(path)).toBeUndefined()
  })
})
