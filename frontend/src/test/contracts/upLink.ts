import { expect } from 'vitest'
import { screen } from '@testing-library/react'

/** What every sub-page (account, goal, investment product, record snapshots) shows above its title
 * (issue #391): one link to its menu parent, named for it, with a decorative arrow. */
export function expectUpLink(parent: string, href: string) {
  const link = screen.getByRole('link', { name: `Back to ${parent}` })
  expect(link).toHaveAttribute('href', href)
  expect(link.textContent).toBe(parent)
  expect(link.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  const title = screen.getByRole('heading', { level: 1 })
  expect(link.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  // One link up, however many places the page links to.
  expect(screen.getAllByRole('link', { name: /^Back to / })).toHaveLength(1)
}
