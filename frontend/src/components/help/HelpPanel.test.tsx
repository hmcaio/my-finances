import { useEffect } from 'react'
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation, useNavigate, type NavigateFunction } from 'react-router-dom'
import { ThemeProvider } from '@mui/material/styles'
import { QueryClientProvider } from '@tanstack/react-query'
import * as articles from '../../help/articles'
import { ColorModeProvider } from '../../providers/colorMode/ColorModeProvider'
import { useHelp } from '../../providers/help/useHelp'
import { LocaleProvider } from '../../providers/locale/LocaleProvider'
import { createTestQueryClient } from '../../test/utils/renderWithQueryClient'
import { restoreViewport, setViewportWidth } from '../../test/utils/viewport'
import { getTheme } from '../../theme'
import { Layout } from '../layout/Layout'

const PHONE = 390
const TABLET = 834
const FLOATING = 1280
const DOCKED = 1600

let navigate: NavigateFunction

function Page() {
  const { openHelp } = useHelp()!
  const { pathname, hash } = useLocation()
  const router = useNavigate()
  useEffect(() => {
    navigate = router
  })
  return (
    <>
      <p data-testid="path">{pathname + hash}</p>
      <button onClick={(event) => openHelp(event.currentTarget)}>Open help</button>
    </>
  )
}

function renderPage(width: number, path = '/ledger') {
  setViewportWidth(width)
  return render(
    <QueryClientProvider client={createTestQueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <ThemeProvider theme={getTheme('light')}>
          <ColorModeProvider>
            <LocaleProvider>
              <Layout>
                <Page />
              </Layout>
            </LocaleProvider>
          </ColorModeProvider>
        </ThemeProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const setup = () => userEvent.setup({ delay: null })

/** The panel in either shape: an `aside` beside the page, a dialog over it. */
const panel = () =>
  screen.queryByRole('complementary', { name: 'Help' }) ??
  screen.queryByRole('dialog', { name: 'Help' })

async function open(user: ReturnType<typeof setup>) {
  await user.click(screen.getByRole('button', { name: 'Open help' }))
  return within(
    await waitFor(() => {
      expect(panel()).toBeInTheDocument()
      return panel()!
    }),
  )
}

const closed = () => waitFor(() => expect(panel()).not.toBeInTheDocument())

const title = () => within(panel()!).getByRole('heading', { level: 2 }).textContent

/** The padding the content column gives up to the docked panel, in px. */
const contentPadding = () =>
  parseFloat(getComputedStyle(screen.getByRole('main').parentElement!).paddingRight || '0')

describe('HelpPanel', () => {
  beforeEach(() => {
    vi.spyOn(articles, 'loadArticle').mockImplementation((locale, topic) =>
      Promise.resolve(`The ${locale} article of ${topic}.`),
    )
  })

  afterEach(() => {
    vi.restoreAllMocks()
    restoreViewport()
  })

  it('is closed until opened, and loads no article before that', () => {
    renderPage(FLOATING)

    expect(panel()).not.toBeInTheDocument()
    expect(articles.loadArticle).not.toHaveBeenCalled()
  })

  it.each([
    [PHONE, 'dialog'],
    [599, 'dialog'],
    [TABLET, 'dialog'],
    [1199, 'dialog'],
    [1200, 'complementary'],
    [1535, 'complementary'],
    [1536, 'complementary'],
    [DOCKED, 'complementary'],
  ])('at %ipx is a %s', async (width, role) => {
    const user = setup()
    renderPage(width)

    await open(user)

    expect(screen.getByRole(role, { name: 'Help' })).toBeInTheDocument()
    // Only the overlay dims the page.
    expect(document.querySelectorAll('.MuiBackdrop-root')).toHaveLength(role === 'dialog' ? 1 : 0)
  })

  it.each([
    [1535, 0],
    [1536, 360],
    [DOCKED, 360],
  ])('at %ipx gives the content column %ipx of padding', async (width, padding) => {
    const user = setup()
    renderPage(width)
    expect(contentPadding()).toBe(0)

    await open(user)

    expect(contentPadding()).toBe(padding)
  })

  it('takes the padding back when closed', async () => {
    const user = setup()
    renderPage(DOCKED)
    const help = await open(user)

    await user.click(help.getByRole('button', { name: 'Close help' }))

    await closed()
    expect(contentPadding()).toBe(0)
  })

  it("shows the article of the page's topic, and follows the route", async () => {
    const user = setup()
    renderPage(FLOATING)

    const help = await open(user)

    expect(title()).toBe('Ledger')
    expect(await help.findByText('The en article of ledger.')).toBeInTheDocument()

    act(() => void navigate('/goals/42'))

    expect(title()).toBe('Goal page')
    expect(await help.findByText('The en article of goal.')).toBeInTheDocument()
  })

  it('shows the article in the language of the app', async () => {
    localStorage.setItem('my-finances:locale', 'pt-BR')
    const user = setup()
    renderPage(FLOATING)

    await user.click(screen.getByRole('button', { name: 'Open help' }))
    const help = within(await screen.findByRole('complementary', { name: 'Ajuda' }))

    expect(await help.findByText('The pt-BR article of ledger.')).toBeInTheDocument()
    expect(help.getByRole('heading', { level: 2 })).toHaveTextContent('Lançamentos')
  })

  it('shows the topic list on a page without an article', async () => {
    const user = setup()
    renderPage(FLOATING, '/settings/preferences')

    const help = await open(user)

    expect(title()).toBe('All topics')
    expect(help.queryByRole('button', { name: 'All topics' })).not.toBeInTheDocument()
    expect(articles.loadArticle).not.toHaveBeenCalled()
  })

  it('lists every topic from "All topics": the basics, then the navigation groups', async () => {
    const user = setup()
    renderPage(FLOATING)
    const help = await open(user)

    await user.click(help.getByRole('button', { name: 'All topics' }))

    expect(title()).toBe('All topics')
    expect(help.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Overview',
      'Plan',
      'Invest',
      'Track',
      'Settings',
    ])
    expect(help.getAllByRole('link').map((link) => link.textContent)).toEqual([
      'Basics',
      'Dashboard',
      'Ledger',
      'Accounts',
      'Account page',
      'Budgets',
      'Recurring',
      'Goals',
      'Goal page',
      'Investments',
      'Record snapshots',
      'Investment product',
      'FII portfolio',
      'Fuel',
      'Reports',
      'Activity',
      'Categories',
      'Institutions',
      'Vehicles',
      'System values',
    ])

    await user.click(help.getByRole('link', { name: 'Fuel' }))

    expect(title()).toBe('Fuel')
    expect(await help.findByText('The en article of fuel.')).toBeInTheDocument()
    expect(screen.getByTestId('path')).toHaveTextContent('/ledger')
  })

  it('forgets a chosen topic on a change of page', async () => {
    const user = setup()
    renderPage(FLOATING)
    const help = await open(user)
    await user.click(help.getByRole('button', { name: 'All topics' }))
    await user.click(help.getByRole('link', { name: 'Fuel' }))

    act(() => void navigate('/budgets'))

    expect(title()).toBe('Budgets')
  })

  describe('links in an article', () => {
    beforeEach(() => {
      vi.mocked(articles.loadArticle).mockImplementation((_locale, topic) =>
        Promise.resolve(
          topic === 'ledger'
            ? [
                'See [Basics](#basics), [categories](/settings/system-values#investment-segments),',
                '[this page](/ledger), [a site](https://example.com) and <b>markup</b>.',
              ].join(' ')
            : `The article of ${topic}.`,
        ),
      )
    })

    it('opens a #topic link in the panel, keeping the focus inside', async () => {
      const user = setup()
      renderPage(FLOATING)
      const help = await open(user)

      await user.click(await help.findByRole('link', { name: 'Basics' }))

      expect(title()).toBe('Basics')
      expect(await help.findByText('The article of basics.')).toBeInTheDocument()
      expect(screen.getByTestId('path')).toHaveTextContent(/^\/ledger$/)
      expect(panel()).toContainElement(document.activeElement as HTMLElement)
    })

    it('follows a /path link in the app', async () => {
      const user = setup()
      renderPage(FLOATING)
      const help = await open(user)

      await user.click(await help.findByRole('link', { name: 'categories' }))

      expect(screen.getByTestId('path')).toHaveTextContent(
        '/settings/system-values#investment-segments',
      )
      expect(title()).toBe('System values')
      expect(panel()).toContainElement(document.activeElement as HTMLElement)
    })

    it('marks a link to a page with an arrow, and not a link to a topic', async () => {
      const user = setup()
      renderPage(FLOATING)
      const help = await open(user)

      const page = await help.findByRole('link', { name: 'categories' })
      const topic = help.getByRole('link', { name: 'Basics' })

      expect(within(page).getByTestId('ShortcutIcon')).toBeInTheDocument()
      expect(within(topic).queryByTestId('ShortcutIcon')).not.toBeInTheDocument()
    })

    it.each(['categories', 'this page'])(
      'closes the overlay on following the "%s" link, the page\'s own included',
      async (name) => {
        const user = setup()
        renderPage(TABLET)
        const help = await open(user)

        await user.click(await help.findByRole('link', { name }))

        await closed()
      },
    )

    it('keeps any other link, and raw HTML, out of the page', async () => {
      const user = setup()
      renderPage(FLOATING)
      const help = await open(user)

      expect(await help.findByText(/a site/)).toBeInTheDocument()
      expect(help.queryByRole('link', { name: 'a site' })).not.toBeInTheDocument()
      expect(panel()!.querySelector('b')).toBeNull()
    })
  })

  it.each([PHONE, TABLET, 1199])('closes on a change of page at %ipx', async (width) => {
    const user = setup()
    renderPage(width)
    await open(user)

    act(() => void navigate('/budgets'))

    await closed()
    // And it stays closed back on the first page.
    act(() => void navigate(-1))
    expect(panel()).not.toBeInTheDocument()
  })

  it.each([1200, DOCKED])('stays open across pages at %ipx', async (width) => {
    const user = setup()
    renderPage(width)
    await open(user)

    act(() => void navigate('/budgets'))

    expect(title()).toBe('Budgets')
  })

  it.each([PHONE, TABLET, FLOATING, DOCKED])(
    'at %ipx takes the focus on open and hands it back on Escape',
    async (width) => {
      const user = setup()
      renderPage(width)
      await open(user)

      await waitFor(() => expect(panel()).toContainElement(document.activeElement as HTMLElement))

      await user.keyboard('{Escape}')

      await closed()
      expect(screen.getByRole('button', { name: 'Open help' })).toHaveFocus()
    },
  )

  it.each([TABLET, FLOATING])('at %ipx hands the focus back from its ✕', async (width) => {
    const user = setup()
    renderPage(width)
    const help = await open(user)

    await user.click(help.getByRole('button', { name: 'Close help' }))

    await closed()
    expect(screen.getByRole('button', { name: 'Open help' })).toHaveFocus()
  })

  it('shows a skeleton while the article loads', async () => {
    vi.mocked(articles.loadArticle).mockReturnValue(new Promise(() => {}))
    const user = setup()
    renderPage(FLOATING)

    const help = await open(user)

    expect(await help.findByRole('status', { name: 'Loading the article' })).toBeInTheDocument()
  })

  it('offers Retry when the article fails to load', async () => {
    vi.mocked(articles.loadArticle).mockRejectedValueOnce(new Error('chunk'))
    const user = setup()
    renderPage(FLOATING)
    const help = await open(user)

    expect(await help.findByText(/Could not load data/)).toBeInTheDocument()
    await user.click(help.getByRole('button', { name: 'Retry' }))

    expect(await help.findByText('The en article of ledger.')).toBeInTheDocument()
    expect(help.queryByText(/Could not load data/)).not.toBeInTheDocument()
  })
})
