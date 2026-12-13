import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { server } from './mocks/server'
import { seedCheckingAccount } from './mocks/handlers/accounts'
import { emittedCss } from './test/utils/emittedCss'
import { renderApp } from './test/utils/renderApp'
import { stubMatchMedia } from './test/utils/viewport'

const FIRST_LOAD = { timeout: 4000 }

describe('App', () => {
  // The router reads the real jsdom URL, which the navigation test leaves on /accounts.
  beforeEach(() => window.history.pushState({}, '', '/'))

  it('renders the nav on the dashboard and navigates to another page on a link click', async () => {
    stubMatchMedia()
    const user = userEvent.setup({ delay: null })
    renderApp()

    // The first lazy page of a worker can outlast the 1s default on a loaded machine.
    expect(
      await screen.findByRole('heading', { name: 'Dashboard' }, FIRST_LOAD),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Accounts' })).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'Accounts' }))

    // AccountsPage renders once routed to - its "Show closed" checkbox is a good marker
    // that the Accounts route (not just the nav highlight) actually took over the page.
    expect(await screen.findByRole('checkbox', { name: 'Show closed' })).toBeInTheDocument()
  })

  // The shell sits outside `PageErrorBoundary`: only the router's `errorElement` is left.
  it("shows the app's own fallback when the shell crashes", async () => {
    stubMatchMedia()
    const wide = window.matchMedia
    // `Layout` is what asks for the desktop breakpoint.
    window.matchMedia = (query) => {
      if (query.includes('min-width:1200px')) throw new Error('shell crash')
      return wide(query)
    }
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    onTestFinished(() => consoleError.mockRestore())
    renderApp()

    expect(
      await screen.findByText('Something went wrong on this page', undefined, FIRST_LOAD),
    ).toBeInTheDocument()
    expect(screen.queryByText(/shell crash|Unexpected Application Error/)).not.toBeInTheDocument()
    // The router stays out of the console (ADR 0011): React's root handlers log the crash.
    expect(consoleError.mock.calls.flat()).not.toContain(
      'React Router caught the following error during render',
    )
  })

  describe('native UI color scheme', () => {
    afterEach(() => localStorage.clear())

    // The stored mode wins over the OS preference, so the same stub covers both: it is the
    // toggle, not the media query, that has to reach <html>.
    it.each(['dark', 'light'])(
      'declares color-scheme: %s on <html> for that mode',
      async (mode) => {
        stubMatchMedia()
        localStorage.setItem('my-finances:color-mode', mode)
        renderApp()
        await screen.findByRole('heading', { name: 'Dashboard' })

        // A literal regex that captures the value (not one built from `mode`), so the assertion
        // names the scheme the `html` rule actually declares.
        expect(/html\{[^}]*color-scheme:(\w+)/.exec(emittedCss())?.[1]).toBe(mode)
      },
    )
  })

  // MUI's own texts (Autocomplete's Open button) follow the language toggle (issue #379).
  it.each([
    { locale: 'en', add: 'Add account', open: 'Open' },
    { locale: 'pt-BR', add: 'Adicionar conta', open: 'Abrir' },
  ])('names MUI built-ins in $locale', async ({ locale, add, open }) => {
    stubMatchMedia()
    localStorage.setItem('my-finances:locale', locale)
    window.history.pushState({}, '', '/accounts')
    const user = userEvent.setup({ delay: null })
    renderApp()

    await user.click(await screen.findByRole('button', { name: add }, FIRST_LOAD))

    expect(await screen.findByRole('button', { name: open })).toBeInTheDocument()
  })

  it('routes the Reports nav link to the reports page', async () => {
    stubMatchMedia()
    const user = userEvent.setup({ delay: null })
    renderApp()
    await screen.findByRole('heading', { name: 'Dashboard' })

    await user.click(screen.getByRole('link', { name: 'Reports' }))

    expect(await screen.findByRole('button', { name: 'Generate' })).toBeInTheDocument()
  })

  describe('onboarding gate (F011)', () => {
    it('shows onboarding instead of the app shell when no account exists, closed ones included', async () => {
      stubMatchMedia()
      // The gate asks the cheap count endpoint (closed accounts included), not the list that
      // computes every balance (issue #189).
      let listRequested = false
      server.use(
        http.get('/api/accounts/count', () => HttpResponse.json({ count: 0 })),
        http.get('/api/accounts', () => {
          listRequested = true
          return HttpResponse.json([])
        }),
      )
      renderApp()

      expect(await screen.findByRole('heading', { name: /welcome/i })).toBeInTheDocument()
      expect(listRequested).toBe(false)
      expect(screen.queryByRole('link', { name: 'Accounts' })).not.toBeInTheDocument()
      expect(screen.queryByRole('heading', { name: 'Dashboard' })).not.toBeInTheDocument()
    })

    it('returns to onboarding after the last account is deleted', async () => {
      stubMatchMedia()
      window.history.pushState({}, '', '/accounts')
      // One open account with no history; the delete empties the list the gate refetches.
      const only = { ...seedCheckingAccount }
      let rows = [only]
      server.use(
        http.get('/api/accounts', () => HttpResponse.json(rows)),
        http.get('/api/accounts/count', () => HttpResponse.json({ count: rows.length })),
        http.delete('/api/accounts/:id', () => {
          rows = []
          return new HttpResponse(null, { status: 204 })
        }),
      )
      const user = userEvent.setup({ delay: null })
      renderApp()

      await user.click(await screen.findByRole('button', { name: `Actions for ${only.name}` }))
      await user.click(screen.getByRole('menuitem', { name: 'Delete' }))
      await user.click(screen.getByRole('button', { name: 'Delete account' }))

      expect(await screen.findByRole('heading', { name: /welcome/i })).toBeInTheDocument()
    })

    it('moves into the normal app after the first account is created', async () => {
      stubMatchMedia()
      // An empty database until the first account is created (a refetch must see it).
      let created = false
      server.use(
        http.get('/api/accounts/count', () =>
          created ? undefined : HttpResponse.json({ count: 0 }),
        ),
        http.post('/api/accounts', () => {
          created = true
        }),
      )
      const user = userEvent.setup({ delay: null })
      renderApp()

      await screen.findByRole('heading', { name: /welcome/i })
      await screen.findByRole('combobox', { name: 'Institution' })
      await user.type(screen.getByLabelText(/^Name( \*)?$/), 'Main checking')
      await user.click(screen.getByRole('button', { name: 'Next · Categories' }))

      expect(await screen.findByRole('button', { name: /^Finish/ })).toBeInTheDocument()
      expect(screen.queryByRole('heading', { name: 'Dashboard' })).not.toBeInTheDocument()
    })

    // F035: creating the account alone already flips `hasAccounts` to `true` (every mutation
    // invalidates every query, frontend CLAUDE.md), well before the category-suggestions step
    // finishes. Without App.tsx's own `inOnboarding` latch, that refetch would swap onboarding
    // for the dashboard mid-flow and silently skip step 2 - this proves step 2 actually survives
    // the `hasAccounts` flip, and only the user finishing it (not the mutation) leaves onboarding.
    it('stays on the category-suggestions step after account creation, until Finish is clicked', async () => {
      stubMatchMedia()
      let created = false
      const categoriesCreated: string[] = []
      server.use(
        http.get('/api/accounts/count', () =>
          created ? undefined : HttpResponse.json({ count: 0 }),
        ),
        http.post('/api/accounts', () => {
          created = true
        }),
        http.post('/api/categories', async ({ request }) => {
          const body = (await request.json()) as { name: string }
          categoriesCreated.push(body.name)
          return HttpResponse.json({ id: body.name, ...body, builtIn: false }, { status: 201 })
        }),
      )
      const user = userEvent.setup({ delay: null })
      renderApp()

      await screen.findByRole('heading', { name: /welcome/i })
      await screen.findByRole('combobox', { name: 'Institution' })
      await user.type(screen.getByLabelText(/^Name( \*)?$/), 'Main checking')
      await user.click(screen.getByRole('button', { name: 'Next · Categories' }))

      // Step 2 is up, hasAccounts has already flipped true in the background - onboarding must
      // not have been swapped out for the dashboard.
      expect(await screen.findByText('Suggested categories')).toBeInTheDocument()
      expect(screen.queryByRole('heading', { name: 'Dashboard' })).not.toBeInTheDocument()

      await user.click(screen.getByRole('button', { name: /^Finish/ }))

      expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()
      expect(categoriesCreated.length).toBeGreaterThan(0)
    })

    it('shows a retryable load error, not onboarding, when the accounts check fails', async () => {
      stubMatchMedia()
      server.use(
        http.get('/api/accounts/count', () => new HttpResponse(null, { status: 500 }), {
          once: true,
        }),
      )
      const user = userEvent.setup({ delay: null })
      renderApp()

      expect(await screen.findByText(/Could not load data/)).toBeInTheDocument()
      expect(screen.queryByRole('heading', { name: /welcome/i })).not.toBeInTheDocument()

      await user.click(screen.getByRole('button', { name: 'Retry' }))

      expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()
    })
  })
})
