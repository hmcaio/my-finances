import type { ReactNode } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter, useLocation } from 'react-router-dom'
import { http, HttpResponse } from 'msw'
import { ThemeProvider } from '@mui/material/styles'
import { QueryClientProvider } from '@tanstack/react-query'
import { server } from '../../mocks/server'
import { isMockSessionActive } from '../../mocks/handlers/auth'
import { seedBackupStatusUnknown } from '../../mocks/handlers/backupStatus'
import { createTestQueryClient } from '../../test/utils/renderWithQueryClient'
import { emittedCss, emotionClass } from '../../test/utils/emittedCss'
import { getTheme } from '../../theme'
import { ColorModeProvider } from '../../providers/colorMode/ColorModeProvider'
import { LocaleProvider } from '../../providers/locale/LocaleProvider'
import { restoreViewport, setViewportWidth } from '../../test/utils/viewport'
import { publish } from '../../providers/notifications/notificationStore'
import { Layout } from './Layout'
import { PageHeader } from './PageHeader'

const DESKTOP = 1440
const TABLET = 834
const PHONE = 390

const EVERY_BAND = [
  ['desktop', DESKTOP],
  ['tablet', TABLET],
  ['phone', PHONE],
] as const

const ALL_DESTINATIONS = [
  ['Dashboard', '/'],
  ['Ledger', '/ledger'],
  ['Accounts', '/accounts'],
  ['Budgets', '/budgets'],
  ['Recurring', '/recurring'],
  ['Goals', '/goals'],
  ['Investments', '/investments'],
  ['FII Portfolio', '/fii'],
  ['Fuel', '/fuel'],
  ['Reports', '/reports'],
  ['Activity', '/activity'],
  ['Settings', '/settings'],
]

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

const mainNav = () => screen.getByRole('navigation', { name: 'Main' })

/** The names of the current items, so a test also proves there is only one. */
const currentItems = (scope: HTMLElement) =>
  Array.from(scope.querySelectorAll('[aria-current="page"]')).map(
    (item) => item.getAttribute('aria-label') ?? item.textContent,
  )

function expectFooterActions(scope: HTMLElement) {
  for (const name of ['Switch to Portuguese (Brazil)', 'Toggle dark mode', 'Log out']) {
    expect(within(scope).getByRole('button', { name })).toBeVisible()
  }
}

async function openMore(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'More' }))
  return screen.findByRole('dialog', { name: 'More' })
}

const moreClosed = () =>
  waitFor(() => expect(screen.queryByRole('dialog', { name: 'More' })).not.toBeInTheDocument())

describe('Layout', () => {
  afterEach(() => {
    restoreViewport()
    localStorage.clear()
  })

  describe('on desktop (lg and up)', () => {
    it('renders the sidebar with its group headings and every destination', () => {
      setViewportWidth(DESKTOP)
      renderLayout()

      const nav = within(mainNav())
      for (const heading of ['Overview', 'Plan', 'Invest', 'Track']) {
        expect(nav.getByText(heading)).toBeVisible()
      }
      for (const [name, href] of ALL_DESTINATIONS) {
        expect(nav.getByRole('link', { name })).toHaveAttribute('href', href)
      }
      expect(nav.getByRole('list', { name: 'Plan' })).toContainElement(
        nav.getByRole('link', { name: 'Budgets' }),
      )
    })

    it('puts the footer actions in the sidebar and renders no top bar or tab bar', () => {
      setViewportWidth(DESKTOP)
      renderLayout()

      expectFooterActions(mainNav())
      expect(screen.queryByRole('banner')).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'More' })).not.toBeInTheDocument()
    })
  })

  describe('on tablet (sm to lg)', () => {
    it.each([600, TABLET, 1199])('renders the rail of icons at %ipx, each labelled', (width) => {
      setViewportWidth(width)
      renderLayout()

      const nav = within(mainNav())
      for (const [name, href] of ALL_DESTINATIONS) {
        const link = nav.getByRole('link', { name })
        expect(link).toHaveAttribute('aria-label', name)
        expect(link).toHaveAttribute('href', href)
        expect(link).toHaveTextContent('')
      }
      expect(nav.queryByText('Overview')).not.toBeInTheDocument()
      expectFooterActions(mainNav())
      expect(screen.queryByRole('banner')).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'More' })).not.toBeInTheDocument()
    })

    // The focus tooltip needs `:focus-visible`, which jsdom lacks: e2e/shell.spec.ts covers it.
    it('shows an item label as a tooltip on hover', async () => {
      setViewportWidth(TABLET)
      const user = userEvent.setup({ delay: null })
      renderLayout()

      await user.hover(screen.getByRole('link', { name: 'Budgets' }))

      expect(await screen.findByRole('tooltip')).toHaveTextContent('Budgets')
    })
  })

  describe('on a phone (below sm)', () => {
    it.each([
      ['/budgets', 'Budgets'],
      ['/', 'Dashboard'],
      ['/accounts/42', 'Accounts'],
      ['/investment-products/7', 'Investments'],
    ])('shows the top bar of %s titled %s', (path, title) => {
      setViewportWidth(PHONE)
      renderLayout({ path })

      expect(screen.getByRole('banner')).toHaveTextContent(title)
    })

    it('has a tab bar with Home, Ledger, Investments and More, and no other destination', () => {
      setViewportWidth(PHONE)
      renderLayout()

      const nav = within(mainNav())
      expect(nav.getAllByRole('link').map((link) => link.textContent)).toEqual([
        'Home',
        'Ledger',
        'Investments',
      ])
      expect(nav.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/')
      expect(nav.getByRole('button', { name: 'More' })).toHaveAttribute('aria-expanded', 'false')
      expect(screen.queryByRole('link', { name: 'Accounts' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Log out' })).not.toBeInTheDocument()
    })

    it('opens More with the other destinations and the three actions', async () => {
      setViewportWidth(PHONE)
      const user = userEvent.setup({ delay: null })
      renderLayout()

      const sheet = within(await openMore(user))

      expect(sheet.getAllByRole('link').map((link) => link.textContent)).toEqual([
        'Accounts',
        'Budgets',
        'Recurring',
        'Goals',
        'FII Portfolio',
        'Fuel',
        'Reports',
        'Activity',
        'Settings',
      ])
      for (const name of ['Português', 'Dark mode', 'Log out']) {
        expect(sheet.getByRole('button', { name })).toBeVisible()
      }
    })

    it('closes More when a destination is followed', async () => {
      setViewportWidth(PHONE)
      const user = userEvent.setup({ delay: null })
      renderLayout({ pageContent: <CurrentPath /> })
      const sheet = within(await openMore(user))

      await user.click(sheet.getByRole('link', { name: 'Accounts' }))

      await moreClosed()
      expect(screen.getByTestId('path')).toHaveTextContent('/accounts')
    })

    it('closes More on the tile of the page already shown', async () => {
      setViewportWidth(PHONE)
      const user = userEvent.setup({ delay: null })
      renderLayout({ path: '/budgets' })
      const sheet = within(await openMore(user))

      await user.click(sheet.getByRole('link', { name: 'Budgets' }))

      await moreClosed()
    })

    it('closes More on Escape', async () => {
      setViewportWidth(PHONE)
      const user = userEvent.setup({ delay: null })
      renderLayout()
      await openMore(user)

      await user.keyboard('{Escape}')

      await moreClosed()
    })

    it('stays closed when in-page navigation returns to the path More was opened from', async () => {
      setViewportWidth(PHONE)
      const user = userEvent.setup({ delay: null })
      renderLayout({ pageContent: <Link to="/">Go home</Link> })
      const sheet = within(await openMore(user))
      await user.click(sheet.getByRole('link', { name: 'Accounts' }))
      await moreClosed()

      await user.click(screen.getByRole('link', { name: 'Go home' }))

      expect(screen.queryByRole('dialog', { name: 'More' })).not.toBeInTheDocument()
    })

    it('switches colour mode and language and logs out from More', async () => {
      setViewportWidth(PHONE)
      const user = userEvent.setup({ delay: null })
      renderLayout()
      const sheet = within(await openMore(user))

      await user.click(sheet.getByRole('button', { name: 'Dark mode' }))
      expect(sheet.getByRole('button', { name: 'Light mode' })).toBeVisible()

      await user.click(sheet.getByRole('button', { name: 'Português' }))
      expect(sheet.getByRole('button', { name: 'English' })).toBeVisible()

      await user.click(sheet.getByRole('button', { name: 'Sair' }))
      await waitFor(() => expect(isMockSessionActive()).toBe(false))
    })
  })

  describe('the page title', () => {
    const title = () => screen.getByRole('heading', { level: 1, name: 'Title' })
    const renderTitled = (width: number, path: string) => {
      setViewportWidth(width)
      renderLayout({ path, pageContent: <h1>Title</h1> })
    }

    it.each(['/', '/accounts', '/recurring', '/settings/categories'])(
      'is only for screen readers on a phone at %s, where the top bar shows it',
      (path) => {
        renderTitled(PHONE, path)

        expect(title()).toHaveStyle({ position: 'absolute', width: '1px' })
      },
    )

    // The top bar names the parent there, not the account, goal or product.
    it.each(['/accounts/42', '/goals/3', '/investments/snapshots', '/investment-products/7'])(
      'stays in view on a phone at %s',
      (path) => {
        renderTitled(PHONE, path)

        expect(title()).not.toHaveStyle({ position: 'absolute' })
      },
    )

    it.each([TABLET, DESKTOP])('stays in view at %ipx', (width) => {
      renderTitled(width, '/accounts')

      expect(title()).not.toHaveStyle({ position: 'absolute' })
    })
  })

  describe('the page help button', () => {
    const renderPage = (width: number, path: string, actions?: ReactNode) => {
      setViewportWidth(width)
      renderLayout({
        path,
        pageContent: (
          <PageHeader title="Title" info="What this page is for.">
            {actions}
          </PageHeader>
        ),
      })
    }
    const help = () => screen.getByRole('button', { name: 'About this page' })
    const headerRow = () =>
      screen.getByRole('heading', { level: 1, name: 'Title' }).parentElement as HTMLElement

    it('moves to the top bar on a phone, where the title is', async () => {
      const user = userEvent.setup({ delay: null })
      renderPage(PHONE, '/ledger', <button>Add</button>)

      expect(screen.getByRole('banner')).toContainElement(help())
      // The actions keep their end of the row.
      expect(screen.getByRole('button', { name: 'Add' }).parentElement).toHaveStyle({
        justifyContent: 'flex-end',
      })

      await user.click(help())

      expect(screen.getByRole('dialog', { name: 'About this page' })).toHaveTextContent(
        'What this page is for.',
      )
    })

    it('leaves no empty row behind on a page without actions', () => {
      renderPage(PHONE, '/activity')

      expect(screen.getByRole('banner')).toContainElement(help())
      expect(headerRow()).toHaveStyle({ marginBottom: '0px' })
    })

    it.each([
      [PHONE, '/accounts/42'],
      [PHONE, '/investments/snapshots'],
      [TABLET, '/ledger'],
      [DESKTOP, '/ledger'],
    ])('stays beside the title at %ipx on %s', (width, path) => {
      renderPage(width, path)

      expect(screen.getByRole('main')).toContainElement(help())
    })
  })

  describe('the active item', () => {
    it.each([
      [DESKTOP, '/accounts/42', 'Accounts'],
      [DESKTOP, '/investments/snapshots', 'Investments'],
      [DESKTOP, '/goals/3', 'Goals'],
      [DESKTOP, '/settings/vehicles', 'Settings'],
      [TABLET, '/investment-products/7', 'Investments'],
      [PHONE, '/', 'Home'],
      [PHONE, '/ledger', 'Ledger'],
    ])('is the only current one at %ipx on %s: %s', (width, path, name) => {
      setViewportWidth(width)
      renderLayout({ path })

      expect(currentItems(mainNav())).toEqual([name])
    })

    it('marks More, and its tile inside, for a destination off the tab bar', async () => {
      setViewportWidth(PHONE)
      const user = userEvent.setup({ delay: null })
      renderLayout({ path: '/budgets' })
      expect(screen.getByRole('button', { name: 'More' })).toHaveAttribute('aria-current', 'true')

      const sheet = await openMore(user)

      expect(currentItems(sheet)).toEqual(['Budgets'])
    })

    it('does not mark More on a tab bar destination', () => {
      setViewportWidth(PHONE)
      renderLayout({ path: '/ledger' })

      expect(screen.getByRole('button', { name: 'More' })).not.toHaveAttribute('aria-current')
    })
  })

  it.each(EVERY_BAND)(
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

  it.each(EVERY_BAND)('links the logo to the dashboard on %s (issue #324)', async (_n, width) => {
    setViewportWidth(width)
    const user = userEvent.setup({ delay: null })
    renderLayout({ path: '/ledger', pageContent: <CurrentPath /> })

    const brand = screen.getByRole('link', { name: 'My Finances' })
    expect(brand).toHaveAttribute('href', '/')

    await user.click(brand)

    expect(screen.getByTestId('path')).toHaveTextContent(/^\/$/)
  })

  it('toggles the language and reflects it in the button label', async () => {
    setViewportWidth(DESKTOP)
    const user = userEvent.setup({ delay: null })
    renderLayout()

    // jsdom's default navigator.language is en-US, so the button shows the language it switches TO.
    const toggle = screen.getByRole('button', { name: 'Switch to Portuguese (Brazil)' })
    expect(toggle).toHaveTextContent('PT')

    await user.click(toggle)

    expect(screen.getByRole('button', { name: 'Mudar para inglês' })).toHaveTextContent('EN')
    expect(screen.getByRole('navigation', { name: 'Principal' })).toHaveTextContent('Planejar')
  })

  it.each(EVERY_BAND)('renders the notification host once on %s (F040)', (_name, width) => {
    setViewportWidth(width)
    renderLayout()

    act(() => publish('Transaction saved'))

    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.getByRole('status')).toHaveTextContent('Transaction saved')
  })

  it('shows the backup banner after the navigation and above the page (F018)', async () => {
    server.use(
      http.get('/api/backup-status', () =>
        HttpResponse.json({ ...seedBackupStatusUnknown, state: 'OK', localOnly: true }),
      ),
    )
    setViewportWidth(DESKTOP)
    renderLayout()

    const banner = await screen.findByRole('alert')

    expect(mainNav().compareDocumentPosition(banner)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(banner.compareDocumentPosition(screen.getByRole('main'))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
  })

  it('pads the content with 16px below sm and 24px from sm up, capped at 1600px', () => {
    setViewportWidth(TABLET)
    const tablet = renderLayout()
    expect(screen.getByRole('main')).toHaveStyle({ padding: '24px', maxWidth: '1600px' })
    tablet.unmount()

    setViewportWidth(PHONE)
    renderLayout()
    expect(screen.getByRole('main')).toHaveStyle({ paddingTop: '16px', paddingLeft: '16px' })
  })

  it('keeps the end of the page clear of the tab bar on a phone', () => {
    setViewportWidth(PHONE)
    renderLayout()

    const main = emotionClass(screen.getByRole('main'))
    expect(emittedCss()).toMatch(
      new RegExp(`\\.${main}\\{[^}]*padding-bottom:calc\\(16px \\+ calc\\(64px \\+ env`),
    )
  })
})
