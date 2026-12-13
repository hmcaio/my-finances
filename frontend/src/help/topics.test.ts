import { Children, createElement, type ReactElement } from 'react'
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import { Navigate, Route, Routes, type RouteProps } from 'react-router-dom'
import { SettingsPage } from '../features/settings/SettingsPage'
import { NAV_GROUPS } from '../components/layout/navItems'
import { AuthenticatedRoutes } from '../routes/AuthenticatedRoutes'
import {
  SystemValuesRedirect,
  TransactionsRedirect,
  TransfersRedirect,
} from '../routes/LegacyRedirects'
import { renderWithRouter } from '../test/utils/testUtils'
import { TOPICS, topicForPath } from './topics'

const REDIRECTS: unknown[] = [
  Navigate,
  TransactionsRedirect,
  TransfersRedirect,
  SystemValuesRedirect,
]

/** The paths of the route table that lead to a page of their own, redirects left out. */
function pagePaths(): string[] {
  const table = AuthenticatedRoutes() as ReactElement<{ children: ReactElement[] }>
  return Children.toArray(table.props.children)
    .map((route) => (route as ReactElement<RouteProps>).props)
    .filter((props) => !REDIRECTS.includes((props.element as ReactElement).type))
    .map((props) => props.path as string)
}

describe('topicForPath', () => {
  it('has a topic for every page of the route table', () => {
    const paths = pagePaths()
    // Guards the guard: an empty or partly read table would pass the loop below.
    expect(paths).toEqual(expect.arrayContaining(['/', '/ledger', '/goals/:id', '/activity']))

    const without = paths
      // The Settings tabs are covered one by one below.
      .filter((path) => path !== '/settings/:tab')
      .filter((path) => topicForPath(path.replace(':id', '42')) === null)

    expect(without).toEqual([])
  })

  it.each([
    ['/', 'dashboard'],
    ['/ledger', 'ledger'],
    ['/accounts', 'accounts'],
    ['/accounts/42', 'account'],
    ['/budgets', 'budgets'],
    ['/recurring', 'recurring'],
    ['/goals', 'goals'],
    ['/goals/42', 'goal'],
    ['/investments', 'investments'],
    ['/investments/snapshots', 'record-snapshots'],
    ['/investment-products/42', 'investment-product'],
    ['/fii', 'fii'],
    ['/fuel', 'fuel'],
    ['/reports', 'reports'],
    ['/activity', 'activity'],
    ['/settings', 'settings-categories'],
  ])('gives %s the %s topic', (path, topic) => {
    expect(topicForPath(path)).toBe(topic)
  })

  it('gives every Settings tab its own topic, and Preferences the topic list', async () => {
    renderWithRouter(
      createElement(
        Routes,
        null,
        createElement(Route, { path: '/settings/:tab', element: createElement(SettingsPage) }),
      ),
      { initialEntries: ['/settings/categories'] },
    )
    const tabs = (await screen.findAllByRole('tab')).map((tab) => tab.getAttribute('href')!)

    expect(Object.fromEntries(tabs.map((path) => [path, topicForPath(path)]))).toEqual({
      '/settings/categories': 'settings-categories',
      '/settings/institutions': 'settings-institutions',
      '/settings/vehicles': 'settings-vehicles',
      '/settings/system-values': 'settings-system-values',
      '/settings/preferences': null,
    })
  })

  it('gives an address that is no page the topic list', () => {
    expect(topicForPath('/no-such-page')).toBeNull()
    expect(topicForPath('/accounts/42/more')).toBeNull()
  })
})

describe('TOPICS', () => {
  it('lists the basics first, then the pages grouped and ordered like the navigation', () => {
    expect(TOPICS.map(({ id }) => id)).toEqual([
      'basics',
      'dashboard',
      'ledger',
      'accounts',
      'account',
      'budgets',
      'recurring',
      'goals',
      'goal',
      'investments',
      'record-snapshots',
      'investment-product',
      'fii',
      'fuel',
      'reports',
      'activity',
      'settings-categories',
      'settings-institutions',
      'settings-vehicles',
      'settings-system-values',
    ])
    const groups = TOPICS.map(({ group }) => group).filter((group) => group !== null)
    expect([...new Set(groups)]).toEqual(NAV_GROUPS.map(({ key }) => key))
    expect(TOPICS.filter(({ group }) => group === null).map(({ id }) => id)).toEqual(['basics'])
  })

  it('titles each topic from the help translations', () => {
    expect(TOPICS.map(({ titleKey }) => titleKey)).toEqual(TOPICS.map(({ id }) => `topics.${id}`))
  })
})
