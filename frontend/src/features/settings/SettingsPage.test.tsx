import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { ThemeProvider } from '@mui/material/styles'
import { QueryClientProvider } from '@tanstack/react-query'
import { createTestQueryClient } from '../../test/utils/renderWithQueryClient'
import { restoreViewport, setViewportWidth, VIEWPORT } from '../../test/utils/viewport'
import { ColorModeProvider } from '../../providers/colorMode/ColorModeProvider'
import { useColorMode } from '../../providers/colorMode/useColorMode'
import { LocaleProvider } from '../../providers/locale/LocaleProvider'
import { PageErrorBoundary } from '../../routes/PageErrorBoundary'
import { getTheme } from '../../theme'
import { SettingsPage } from './SettingsPage'
import { version } from '../../../package.json'

function Probe() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { mode } = useColorMode()
  return (
    <>
      <p data-testid="path">{pathname}</p>
      <p data-testid="mode">{mode}</p>
      <button onClick={() => void navigate(-1)}>history back</button>
    </>
  )
}

function renderAt(...entries: string[]) {
  return render(
    <QueryClientProvider client={createTestQueryClient()}>
      <ColorModeProvider>
        <LocaleProvider>
          <ThemeProvider theme={getTheme('light')}>
            <MemoryRouter initialEntries={entries} initialIndex={entries.length - 1}>
              <PageErrorBoundary>
                <Routes>
                  <Route path="/before" element={<p>before</p>} />
                  <Route path="/settings" element={<SettingsPage />} />
                  <Route path="/settings/:tab" element={<SettingsPage />} />
                </Routes>
              </PageErrorBoundary>
              <Probe />
            </MemoryRouter>
          </ThemeProvider>
        </LocaleProvider>
      </ColorModeProvider>
    </QueryClientProvider>,
  )
}

const path = () => screen.getByTestId('path')
const tab = (name: string) => screen.getByRole('tab', { name })
const panel = () => screen.getByRole('tabpanel')

const TAB_NAMES = ['Categories', 'Institutions', 'Vehicles', 'System values', 'Preferences']

describe('SettingsPage', () => {
  const scrollIntoView = vi.fn()

  beforeEach(() => {
    setViewportWidth(VIEWPORT.desktop)
    // jsdom has no layout, so no scrollIntoView either.
    Element.prototype.scrollIntoView = scrollIntoView
  })
  afterEach(() => {
    scrollIntoView.mockReset()
    Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
    restoreViewport()
    localStorage.clear()
  })

  it('has one Settings heading and the five tabs, each a link to its own address', () => {
    renderAt('/settings/categories')

    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument()
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(TAB_NAMES)
    expect(tab('System values')).toHaveAttribute('href', '/settings/system-values')
  })

  it.each([
    ['institutions', 'Institutions', 'Nubank', 'Add institution'],
    ['vehicles', 'Vehicles', 'Corolla', 'Add vehicle'],
  ])('/settings/%s selects its tab and shows its list', async (slug, name, row, addButton) => {
    renderAt(`/settings/${slug}`)

    expect(tab(name)).toHaveAttribute('aria-selected', 'true')
    expect(panel()).toHaveAccessibleName(name)
    expect(await within(panel()).findByRole('cell', { name: row })).toBeInTheDocument()
    expect(within(panel()).getByRole('button', { name: addButton })).toBeVisible()
    // The tab names the list, so it brings no heading of its own.
    expect(screen.getAllByRole('heading')).toHaveLength(1)
  })

  it('/settings/categories selects its tab and shows an Expense and an Income card', async () => {
    renderAt('/settings/categories')

    expect(tab('Categories')).toHaveAttribute('aria-selected', 'true')
    expect(panel()).toHaveAccessibleName('Categories')
    expect(await within(panel()).findByRole('cell', { name: 'Groceries' })).toBeInTheDocument()
    expect(within(panel()).getAllByRole('button', { name: 'Add category' })).toHaveLength(2)
    expect(
      within(panel())
        .getAllByRole('heading', { level: 2 })
        .map((heading) => heading.textContent),
    ).toEqual(['Expense', 'Income'])
  })

  it.each(['/settings', '/settings/nonsense'])('redirects %s to Categories', (from) => {
    renderAt(from)

    expect(path()).toHaveTextContent('/settings/categories')
    expect(tab('Categories')).toHaveAttribute('aria-selected', 'true')
  })

  it('leaves no history entry behind for the redirect', async () => {
    const user = userEvent.setup({ delay: null })
    renderAt('/before', '/settings')

    await user.click(screen.getByRole('button', { name: 'history back' }))

    expect(path()).toHaveTextContent('/before')
  })

  it('moves between tabs with the arrow keys and opens one with Enter, keeping focus', async () => {
    const user = userEvent.setup({ delay: null })
    renderAt('/settings/categories')
    tab('Categories').focus()

    await user.keyboard('{ArrowRight}')
    expect(tab('Institutions')).toHaveFocus()
    await user.keyboard('{ArrowRight}{ArrowLeft}')
    expect(tab('Institutions')).toHaveFocus()
    await user.keyboard('{Enter}')

    expect(path()).toHaveTextContent('/settings/institutions')
    expect(tab('Institutions')).toHaveAttribute('aria-selected', 'true')
    expect(tab('Institutions')).toHaveFocus()
  })

  it('goes back to the previous tab with the browser history', async () => {
    const user = userEvent.setup({ delay: null })
    renderAt('/settings/categories')
    await user.click(tab('Vehicles'))

    await user.click(screen.getByRole('button', { name: 'history back' }))

    expect(tab('Categories')).toHaveAttribute('aria-selected', 'true')
  })

  it('shows the three read-only lists on the System values tab', async () => {
    renderAt('/settings/system-values')

    const payment = within(screen.getByRole('region', { name: 'Payment Methods' }))
    const categories = within(screen.getByRole('region', { name: 'Investment categories' }))
    const segments = within(screen.getByRole('region', { name: 'Investment segments' }))
    expect(await payment.findByRole('cell', { name: 'Debit Card' })).toBeInTheDocument()
    expect(await categories.findByRole('cell', { name: /Fixed Income/ })).toBeInTheDocument()
    expect(await segments.findByRole('cell', { name: 'Logistics' })).toBeInTheDocument()
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Payment Methods',
      'Investment categories',
      'Investment segments',
    ])
    expect(within(panel()).queryByRole('button', { name: /add|rename|delete/i })).toBeNull()
    expect(scrollIntoView).not.toHaveBeenCalled()
  })

  it.each(['payment-methods', 'investment-categories', 'investment-segments'])(
    'scrolls to #%s once the lists have loaded',
    async (anchor) => {
      renderAt(`/settings/system-values#${anchor}`)

      await waitFor(() => expect(scrollIntoView).toHaveBeenCalledTimes(1))

      const target = scrollIntoView.mock.contexts[0] as HTMLElement
      expect(target.id).toBe(anchor)
      expect(screen.getByRole('cell', { name: 'Debit Card' })).toBeInTheDocument()
    },
  )

  it('shows the app version in Preferences', () => {
    renderAt('/settings/preferences')

    expect(within(panel()).getByText(`Version ${version}`)).toBeInTheDocument()
  })

  it('changes the language from Preferences', async () => {
    const user = userEvent.setup({ delay: null })
    renderAt('/settings/preferences')
    const language = within(screen.getByRole('radiogroup', { name: 'Language' }))
    expect(language.getByRole('radio', { name: 'English' })).toBeChecked()

    await user.click(language.getByRole('radio', { name: 'Português' }))

    expect(screen.getByRole('radiogroup', { name: 'Idioma' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Português' })).toBeChecked()
    expect(localStorage.getItem('my-finances:locale')).toBe('pt-BR')
  })

  it('changes the colour mode from Preferences', async () => {
    const user = userEvent.setup({ delay: null })
    renderAt('/settings/preferences')
    const mode = within(screen.getByRole('radiogroup', { name: 'Colour mode' }))
    expect(mode.getByRole('radio', { name: 'Light' })).toBeChecked()

    await user.click(mode.getByRole('radio', { name: 'Dark' }))

    expect(mode.getByRole('radio', { name: 'Dark' })).toBeChecked()
    expect(screen.getByTestId('mode')).toHaveTextContent('dark')
  })
})
