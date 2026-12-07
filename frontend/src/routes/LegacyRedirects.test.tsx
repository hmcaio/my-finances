import { Suspense } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'
import { ColorModeProvider } from '../providers/colorMode/ColorModeProvider'
import { LocaleProvider } from '../providers/locale/LocaleProvider'
import { createTestQueryClient } from '../test/utils/renderWithQueryClient'
import { restoreViewport, setViewportWidth, VIEWPORT } from '../test/utils/viewport'
import { AuthenticatedRoutes } from './AuthenticatedRoutes'
import { TransactionsRedirect, TransfersRedirect } from './LegacyRedirects'

function Where() {
  const { pathname, search, hash, state } = useLocation()
  return (
    <div>
      <span data-testid="url">{`${pathname}${search}${hash}`}</span>
      <span data-testid="state">{JSON.stringify(state)}</span>
    </div>
  )
}

function renderAt(entry: string | { pathname: string; state: unknown }) {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/transactions" element={<TransactionsRedirect />} />
        <Route path="/transfers" element={<TransfersRedirect />} />
        <Route path="/ledger" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('legacy redirects', () => {
  afterEach(() => {
    restoreViewport()
    Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
  })

  it('/transactions goes to /ledger', () => {
    renderAt('/transactions')

    expect(screen.getByTestId('url')).toHaveTextContent('/ledger')
  })

  it('/transactions keeps its query string', () => {
    renderAt('/transactions?x=1&y=2')

    expect(screen.getByTestId('url')).toHaveTextContent('/ledger?x=1&y=2')
  })

  it('/transactions keeps the navigation state (the Fuel page preset)', () => {
    renderAt({ pathname: '/transactions', state: { presetCategoryId: 'cat-fuel' } })

    expect(screen.getByTestId('state')).toHaveTextContent('{"presetCategoryId":"cat-fuel"}')
  })

  it('/transfers goes to /ledger with type=transfer', () => {
    renderAt('/transfers')

    expect(screen.getByTestId('url')).toHaveTextContent('/ledger?type=transfer')
  })

  it('/transfers?focus=ID goes to /ledger?type=transfer&focus=ID', () => {
    renderAt('/transfers?focus=trf-1')

    expect(screen.getByTestId('url')).toHaveTextContent('/ledger?type=transfer&focus=trf-1')
  })

  it('/transfers does not duplicate an existing type parameter', () => {
    renderAt('/transfers?type=income&focus=trf-1')

    expect(screen.getByTestId('url')).toHaveTextContent('/ledger?type=transfer&focus=trf-1')
  })

  // F044: through the app's own route table, so a dropped route shows too.
  it.each(['payment-methods', 'investment-categories', 'investment-segments'])(
    '/settings/%s goes to the System values tab at its anchor',
    async (list) => {
      // The Settings page reads the viewport, and its anchor scroll needs a method jsdom lacks.
      setViewportWidth(VIEWPORT.desktop)
      Element.prototype.scrollIntoView = () => {}
      render(
        <MemoryRouter initialEntries={[`/settings/${list}`]}>
          <Suspense fallback={null}>
            <QueryClientProvider client={createTestQueryClient()}>
              <LocaleProvider>
                <ColorModeProvider>
                  <AuthenticatedRoutes />
                </ColorModeProvider>
              </LocaleProvider>
            </QueryClientProvider>
          </Suspense>
          <Where />
        </MemoryRouter>,
      )

      // The router commits a navigation in a transition, held until the target's chunk loads.
      await waitFor(() =>
        expect(screen.getByTestId('url').textContent).toBe(`/settings/system-values#${list}`),
      )
    },
  )
})
