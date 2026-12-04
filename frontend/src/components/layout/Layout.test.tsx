import type { ReactNode } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter, useLocation } from 'react-router-dom'
import { ThemeProvider } from '@mui/material/styles'
import { QueryClientProvider } from '@tanstack/react-query'
import { createTestQueryClient } from '../../test/utils/renderWithQueryClient'
import { getTheme } from '../../theme'
import { ColorModeProvider } from '../../providers/colorMode/ColorModeProvider'
import { LocaleProvider } from '../../providers/locale/LocaleProvider'
import { restoreViewport, setViewportWidth } from '../../test/utils/viewport'
import { publish } from '../../providers/notifications/notificationStore'
import { Layout } from './Layout'

function CurrentPath() {
  return <p data-testid="path">{useLocation().pathname}</p>
}

function renderLayout({
  pageContent,
  path = '/',
}: { pageContent?: ReactNode; path?: string } = {}) {
  return render(
    <QueryClientProvider client={createTestQueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <ThemeProvider theme={getTheme('light')}>
          <ColorModeProvider>
            <LocaleProvider>
              <Layout>{pageContent ?? <p>page content</p>}</Layout>
            </LocaleProvider>
          </ColorModeProvider>
        </ThemeProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('Layout', () => {
  afterEach(() => {
    restoreViewport()
  })

  it('renders the notification host once, so a published message shows on every page (F040)', () => {
    setViewportWidth(1280)
    renderLayout()

    act(() => publish('Transaction saved'))

    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.getByRole('status')).toHaveTextContent('Transaction saved')
  })

  it.each([
    ['desktop', 1280],
    ['mobile', 390],
  ])(
    'makes a skip link the first tab stop on %s and moves focus to the main region (F040)',
    async (_name, width) => {
      setViewportWidth(width)
      const user = userEvent.setup({ delay: null })
      renderLayout()

      await user.tab()

      const skipLink = screen.getByRole('link', { name: 'Skip to content' })
      expect(skipLink).toHaveFocus()
      expect(skipLink).toHaveAttribute('href', '#main-content')

      await user.keyboard('{Enter}')

      const main = screen.getByRole('main')
      expect(main).toHaveAttribute('id', 'main-content')
      expect(main).toHaveAttribute('tabindex', '-1')
      expect(main).toHaveFocus()
    },
  )

  it.each([
    ['desktop', 1280],
    ['mobile', 390],
  ])(
    'links the title text, and not the empty bar, to the dashboard on %s (issue #324)',
    async (_name, width) => {
      setViewportWidth(width)
      const user = userEvent.setup({ delay: null })
      renderLayout({ path: '/ledger', pageContent: <CurrentPath /> })

      const title = screen.getByRole('link', { name: 'My Finances' })
      expect(title).toHaveAttribute('href', '/')
      // The spacer takes the free width, so the link is no wider than its text.
      expect(title).not.toHaveStyle({ flexGrow: '1' })
      expect(title.nextElementSibling).toHaveStyle({ flexGrow: '1' })
      expect(title.nextElementSibling).toBeEmptyDOMElement()

      await user.click(title)

      expect(screen.getByTestId('path')).toHaveTextContent(/^\/$/)
    },
  )

  it('shows a permanent drawer and no hamburger on desktop', () => {
    setViewportWidth(1280)
    renderLayout()

    expect(screen.getByRole('link', { name: 'Ledger' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Open navigation' })).not.toBeInTheDocument()
    expect(document.querySelector('.MuiDrawer-docked')).toBeInTheDocument()
  })

  it.each([
    ['tablet', 768],
    ['mobile', 390],
    ['just below lg', 1199],
  ])('hides the nav behind a hamburger on %s', async (_name, width) => {
    setViewportWidth(width)
    const user = userEvent.setup({ delay: null })
    renderLayout()

    expect(document.querySelector('.MuiDrawer-docked')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Ledger' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Open navigation' }))

    expect(await screen.findByRole('link', { name: 'Ledger' })).toBeVisible()
  })

  it('links the Goals page in the main nav (F039)', () => {
    setViewportWidth(1280)
    renderLayout()

    expect(screen.getByRole('link', { name: 'Goals' })).toHaveAttribute('href', '/goals')
  })

  it('closes the temporary drawer when a nav link is followed', async () => {
    setViewportWidth(390)
    const user = userEvent.setup({ delay: null })
    renderLayout()
    await user.click(screen.getByRole('button', { name: 'Open navigation' }))

    await user.click(await screen.findByRole('link', { name: 'Accounts' }))

    await waitFor(() =>
      expect(screen.queryByRole('link', { name: 'Accounts' })).not.toBeInTheDocument(),
    )
  })

  it('stays closed when in-page navigation returns to the pathname the drawer was opened from', async () => {
    setViewportWidth(390)
    const user = userEvent.setup({ delay: null })
    renderLayout({ pageContent: <Link to="/">Go home</Link> })

    // Opened while on "/" (the initial route), then navigated away via the drawer link — the
    // drawer correctly closes because the pathname changed.
    await user.click(screen.getByRole('button', { name: 'Open navigation' }))
    await user.click(await screen.findByRole('link', { name: 'Accounts' }))
    await waitFor(() =>
      expect(screen.queryByRole('link', { name: 'Accounts' })).not.toBeInTheDocument(),
    )

    // Page-level navigation (not the hamburger) back to "/" — the exact pathname the drawer was
    // last opened from. It must stay closed: nothing was clicked to open it.
    await user.click(screen.getByRole('link', { name: 'Go home' }))

    expect(screen.queryByRole('link', { name: 'Ledger' })).not.toBeInTheDocument()
  })

  it('keeps the dark-mode toggle reachable at every size', () => {
    for (const width of [390, 768, 1280]) {
      setViewportWidth(width)
      const { unmount } = renderLayout()
      expect(screen.getByRole('button', { name: 'Toggle dark mode' })).toBeVisible()
      unmount()
    }
  })

  it('toggles the language and reflects it in the button label/aria-label', async () => {
    setViewportWidth(1280)
    const user = userEvent.setup({ delay: null })
    renderLayout()

    // jsdom's default navigator.language is en-US, so the initial guess is English and the
    // button shows the language it would switch TO (same convention as the dark-mode icon).
    const toggle = screen.getByRole('button', { name: 'Switch to Portuguese (Brazil)' })
    expect(toggle).toHaveTextContent('PT')

    await user.click(toggle)

    // The label is now rendered in the language just switched TO (pt-BR), same as the button
    // text itself: this is the toggle's "switch away from here" aria-label, now in Portuguese.
    expect(screen.getByRole('button', { name: 'Mudar para inglês' })).toHaveTextContent('EN')
  })

  it('groups the settings pages under a Settings subheader and keeps Reports as a normal item', () => {
    setViewportWidth(1280)
    renderLayout()

    expect(screen.getByText('Settings')).toBeVisible()
    for (const label of ['Categories', 'Institutions', 'Vehicles', 'Reports']) {
      expect(screen.getByRole('link', { name: label })).toBeVisible()
    }
  })

  it('styles the Settings label as a section heading, not a disabled-looking item (F040)', () => {
    setViewportWidth(1280)
    renderLayout()

    expect(screen.getByText('Settings')).toHaveStyle({
      fontWeight: '700',
      textTransform: 'uppercase',
    })
  })

  it('renders the "System values" nav group collapsed by default (F034/ADR 0028)', () => {
    setViewportWidth(1280)
    renderLayout()

    expect(screen.getByRole('button', { name: 'System values' })).toBeVisible()
    for (const label of ['Payment Methods', 'Investment Categories', 'Investment Segments']) {
      expect(screen.queryByRole('link', { name: label })).not.toBeInTheDocument()
    }
  })

  it('expands and collapses the "System values" nav group on click', async () => {
    setViewportWidth(1280)
    const user = userEvent.setup({ delay: null })
    renderLayout()

    await user.click(screen.getByRole('button', { name: 'System values' }))

    for (const label of ['Payment Methods', 'Investment Categories', 'Investment Segments']) {
      expect(await screen.findByRole('link', { name: label })).toBeVisible()
    }
    expect(screen.getByRole('link', { name: 'Payment Methods' })).toHaveAttribute(
      'href',
      '/settings/payment-methods',
    )

    await user.click(screen.getByRole('button', { name: 'System values' }))

    await waitFor(() =>
      expect(screen.queryByRole('link', { name: 'Payment Methods' })).not.toBeInTheDocument(),
    )
  })

  it('pads the content with 16px below sm and 24px from sm up, capped at 1600px', () => {
    setViewportWidth(390)
    const mobile = renderLayout()
    expect(screen.getByRole('main')).toHaveStyle({ padding: '16px', maxWidth: '1600px' })
    mobile.unmount()

    setViewportWidth(768)
    renderLayout()
    expect(screen.getByRole('main')).toHaveStyle({ padding: '24px', maxWidth: '1600px' })
  })
})
