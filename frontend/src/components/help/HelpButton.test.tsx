import { afterEach, describe, expect, it } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { ThemeProvider } from '@mui/material/styles'
import { SettingsPage } from '../../features/settings/SettingsPage'
import { ColorModeProvider } from '../../providers/colorMode/ColorModeProvider'
import { renderWithRouter } from '../../test/utils/testUtils'
import { restoreViewport, setViewportWidth } from '../../test/utils/viewport'
import { getTheme } from '../../theme'
import { DetailHeader } from '../layout/DetailHeader'
import { Layout } from '../layout/Layout'
import { PageHeader } from '../layout/PageHeader'
import { HelpButton } from './HelpButton'

const PHONE = 390
const DESKTOP = 1280

function renderInShell(width: number, path: string, page: React.ReactNode) {
  setViewportWidth(width)
  return renderWithRouter(
    <ThemeProvider theme={getTheme('light')}>
      <ColorModeProvider>
        <Layout>{page}</Layout>
      </ColorModeProvider>
    </ThemeProvider>,
    { initialEntries: [path] },
  )
}

const setup = () => userEvent.setup({ delay: null })
const help = () => screen.getByRole('button', { name: 'Help' })
const heading = () => screen.getByRole('heading', { level: 1 })

describe('HelpButton', () => {
  afterEach(restoreViewport)

  it('opens and closes the panel, and says which it is', async () => {
    const user = setup()
    renderInShell(DESKTOP, '/ledger', <PageHeader title="Ledger" />)
    expect(help()).toHaveAttribute('aria-expanded', 'false')

    await user.click(help())

    const panel = await screen.findByRole('complementary', { name: 'Help' })
    expect(help()).toHaveAttribute('aria-expanded', 'true')
    expect(within(panel).getByRole('heading', { level: 2 })).toHaveTextContent('Ledger')

    await user.click(help())

    await waitFor(() => expect(panel).not.toBeInTheDocument())
    expect(help()).toHaveAttribute('aria-expanded', 'false')
    expect(help()).toHaveFocus()
  })

  it('sits beside the page title', () => {
    renderInShell(DESKTOP, '/ledger', <PageHeader title="Ledger" />)

    expect(help().parentElement).toContainElement(heading())
  })

  it('moves to the top bar on a phone where the bar names the page', () => {
    renderInShell(PHONE, '/ledger', <PageHeader title="Ledger" />)

    expect(screen.getByRole('banner')).toContainElement(help())
  })

  it('stays beside the title of a sub-page on a phone', () => {
    renderInShell(PHONE, '/investments/snapshots', <PageHeader title="Record snapshots" />)

    expect(screen.getByRole('main')).toContainElement(help())
  })

  it('is not beside the h2 of a section', () => {
    renderInShell(DESKTOP, '/settings/system-values', <PageHeader title="List" heading="h2" />)

    expect(screen.queryByRole('button', { name: 'Help' })).not.toBeInTheDocument()
  })

  it("is beside the title of a record's page", () => {
    renderInShell(
      PHONE,
      '/accounts/42',
      <DetailHeader back={{ to: '/accounts', label: 'Accounts' }} title="Itaú" />,
    )

    expect(help().parentElement).toContainElement(heading())
  })

  it.each([
    [DESKTOP, 'main'],
    [PHONE, 'banner'],
  ])('is on Settings at %ipx, in the %s', (width, landmark) => {
    renderInShell(
      width,
      '/settings/vehicles',
      <Routes>
        <Route path="/settings/:tab" element={<SettingsPage />} />
      </Routes>,
    )

    expect(within(screen.getByRole(landmark)).getByRole('button', { name: 'Help' })).toBeVisible()
  })

  it('is not there outside the shell, which has no panel', () => {
    renderWithRouter(<HelpButton />)

    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
