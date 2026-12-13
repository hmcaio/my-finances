import { matchPath } from 'react-router-dom'
import type { NavGroupKey } from '../components/layout/navItems'

export type TopicId =
  | 'basics'
  | 'dashboard'
  | 'ledger'
  | 'accounts'
  | 'account'
  | 'budgets'
  | 'recurring'
  | 'goals'
  | 'goal'
  | 'investments'
  | 'record-snapshots'
  | 'investment-product'
  | 'fii'
  | 'fuel'
  | 'reports'
  | 'activity'
  | 'settings-categories'
  | 'settings-institutions'
  | 'settings-vehicles'
  | 'settings-system-values'

export interface Topic {
  id: TopicId
  /** A key of the `help` namespace: the list renders without loading an article. */
  titleKey: `topics.${TopicId}`
  /** The navigation group it is listed under; `null` for the one that is about no page. */
  group: NavGroupKey | null
}

type Entry = [id: TopicId, group: NavGroupKey | null, ...paths: string[]]

/**
 * Every topic, in the order of the list, with the addresses of its page: a new page is one entry
 * here plus its two articles. `/settings/preferences` has none, so "?" shows the list there.
 */
const ENTRIES: Entry[] = [
  ['basics', null],
  ['dashboard', 'overview', '/'],
  ['ledger', 'overview', '/ledger'],
  ['accounts', 'plan', '/accounts'],
  ['account', 'plan', '/accounts/:id'],
  ['budgets', 'plan', '/budgets'],
  ['recurring', 'plan', '/recurring'],
  ['goals', 'plan', '/goals'],
  ['goal', 'plan', '/goals/:id'],
  ['investments', 'invest', '/investments'],
  ['record-snapshots', 'invest', '/investments/snapshots'],
  ['investment-product', 'invest', '/investment-products/:id'],
  ['fii', 'invest', '/fii'],
  ['fuel', 'track', '/fuel'],
  ['reports', 'track', '/reports'],
  ['activity', 'track', '/activity'],
  ['settings-categories', 'settings', '/settings', '/settings/categories'],
  ['settings-institutions', 'settings', '/settings/institutions'],
  ['settings-vehicles', 'settings', '/settings/vehicles'],
  ['settings-system-values', 'settings', '/settings/system-values'],
]

export const TOPICS: readonly Topic[] = ENTRIES.map(([id, group]) => ({
  id,
  titleKey: `topics.${id}`,
  group,
}))

/** The topic of the page at `pathname`, or `null` where the help shows the topic list. */
export function topicForPath(pathname: string): TopicId | null {
  const entry = ENTRIES.find(([, , ...paths]) => paths.some((path) => matchPath(path, pathname)))
  return entry?.[0] ?? null
}
