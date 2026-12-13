import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { server } from '../../mocks/server'
import {
  accountAlreadyClosedConflictHandler,
  accountCreateConflictHandler,
  accountEditConflictHandler,
  accountsWithInvestmentHandler,
  seedAccounts,
  seedCheckingAccount,
  seedInvestmentAccount,
} from '../../mocks/handlers/accounts'
import { BUILT_IN_INSTITUTION_ID, seedInstitutions } from '../../mocks/handlers/institutions'
import { formatMoney } from '../../i18n/format'
import { expectLoadStates } from '../../test/contracts/loadStates'
import { resolveErrorMessage } from '../../test/utils/errorMessages'
import { renderWithRouter } from '../../test/utils/testUtils'
import { restoreViewport, setViewportWidth, VIEWPORT } from '../../test/utils/viewport'
import { seedNetWorth } from '../../mocks/handlers/netWorth'
import { AccountsPage } from './AccountsPage'
import { pickerField, pickerInput, shownAs } from '../../test/utils/pickers'

function renderPage() {
  return renderWithRouter(<AccountsPage />)
}

/** The add form only exists inside the header's Add dialog. */
async function openAddDialog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'Add account' }))
  return screen.findByRole('dialog')
}

function institutionName(id: string) {
  return seedInstitutions.find((i) => i.id === id)!.name
}

type User = ReturnType<typeof userEvent.setup>

/** The card of the account with this name. */
async function findCard(name: string) {
  const link = await screen.findByRole('link', { name })
  return within(link.closest('li') as HTMLElement)
}

async function openMenu(user: User, name: string) {
  await user.click((await findCard(name)).getByRole('button', { name: `Actions for ${name}` }))
  return screen.findByRole('menu')
}

async function menuAction(user: User, name: string, action: 'Edit' | 'Close' | 'Delete') {
  const menu = await openMenu(user, name)
  await user.click(within(menu).getByRole('menuitem', { name: action }))
}

const showClosed = (user: User) => user.click(screen.getByRole('checkbox', { name: 'Show closed' }))

const section = (name: string) => within(screen.getByRole('region', { name }))

/**
 * Records the body of the next `POST /api/accounts`, then falls through to the default (stateful)
 * handler, so the created row is in the store the follow-up refetch reads.
 */
function captureCreateBody() {
  const sent: { body?: Record<string, unknown> } = {}
  server.use(
    http.post('/api/accounts', async ({ request }) => {
      sent.body = (await request.clone().json()) as Record<string, unknown>
    }),
  )
  return sent
}

describe('AccountsPage', () => {
  beforeEach(() => setViewportWidth(VIEWPORT.desktop))
  afterEach(restoreViewport)

  it('renders only open accounts by default', async () => {
    renderPage()

    const openAccount = seedAccounts.find((a) => !a.closed)!
    const closedAccount = seedAccounts.find((a) => a.closed)!

    expect(await screen.findByText(openAccount.name)).toBeInTheDocument()
    expect(screen.queryByText(closedAccount.name)).not.toBeInTheDocument()
  })

  it('shows closed accounts once the toggle is switched on', async () => {
    const user = userEvent.setup({ delay: null })
    renderPage()
    const openAccount = seedAccounts.find((a) => !a.closed)!
    const closedAccount = seedAccounts.find((a) => a.closed)!
    await screen.findByText(openAccount.name)

    await showClosed(user)

    expect(await screen.findByText(closedAccount.name)).toBeInTheDocument()
  })

  describe('totals strip and groups (F045)', () => {
    const strip = () => screen.getByRole('group', { name: 'Totals' })

    it('shows the group totals of /accounts/totals and the net worth of /net-worth', async () => {
      server.use(
        http.get('/api/accounts/totals', () =>
          // Not the sum of the cards, so the figures can only come from the endpoint.
          HttpResponse.json({ cashAndBank: 111, creditCardsOwed: 22, investments: 333 }),
        ),
        http.get('/api/net-worth', () => HttpResponse.json({ ...seedNetWorth, netWorth: 4444 })),
      )
      renderPage()

      await waitFor(() => expect(strip()).toHaveTextContent('Net worth4,444.00'))
      expect(strip()).toHaveTextContent('Cash and bank111.00')
      expect(strip()).toHaveTextContent('Invested333.00')
      expect(strip()).toHaveTextContent('Owed on cards22.00')
    })

    it('asks for the totals of open accounts only, also with closed ones shown', async () => {
      const asked: (string | null)[] = []
      server.use(
        http.get('/api/accounts/totals', ({ request }) => {
          asked.push(new URL(request.url).searchParams.get('includeClosed'))
          return undefined
        }),
      )
      const user = userEvent.setup({ delay: null })
      renderPage()
      await screen.findByText(seedCheckingAccount.name)

      await showClosed(user)
      await screen.findByRole('region', { name: 'Closed' })

      expect(asked).not.toContain('true')
    })

    it('has one section per group, with its accounts and its total', async () => {
      server.use(accountsWithInvestmentHandler)
      renderPage()
      await screen.findByText(seedCheckingAccount.name)

      const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
      expect(headings).toEqual(['Cash and bank', 'Credit cards', 'Investment accounts'])
      expect(section('Cash and bank').getByRole('link')).toHaveTextContent('Itau Checking')
      expect(section('Credit cards').getByRole('link')).toHaveTextContent('Nubank Credit Card')
      expect(section('Investment accounts').getByRole('link')).toHaveTextContent(
        seedInvestmentAccount.name,
      )
      // The total is the group's accessible description.
      const region = (name: string) => screen.getByRole('region', { name })
      await waitFor(() => expect(region('Credit cards')).toHaveAccessibleDescription('200.00 owed'))
      expect(region('Cash and bank')).toHaveAccessibleDescription('1,000.00')
    })

    it('leaves out a group with no account', async () => {
      renderPage()
      await screen.findByText(seedCheckingAccount.name)

      expect(screen.queryByRole('region', { name: 'Investment accounts' })).not.toBeInTheDocument()
    })

    it('adds a muted Closed section, last, when "Show closed" is checked', async () => {
      const user = userEvent.setup({ delay: null })
      renderPage()
      await screen.findByText(seedCheckingAccount.name)
      expect(screen.queryByRole('region', { name: 'Closed' })).not.toBeInTheDocument()

      await showClosed(user)

      await screen.findByRole('region', { name: 'Closed' })
      const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
      expect(headings.at(-1)).toBe('Closed')
      const card = await findCard('Old Savings')
      expect(card.getByText('Nubank · Savings · closed Jan 2026')).toBeInTheDocument()
      expect(section('Cash and bank').queryByText('Old Savings')).not.toBeInTheDocument()
    })

    it('shows institution, type and balance on the card, a card balance as owed', async () => {
      renderPage()

      const checking = await findCard(seedCheckingAccount.name)
      expect(checking.getByText('Itau · Checking')).toBeInTheDocument()
      expect(checking.getByText('1,000.00')).toBeInTheDocument()
      expect((await findCard('Nubank Credit Card')).getByText('200.00 owed')).toBeInTheDocument()
    })

    it('names only the type of an account with no institution', async () => {
      server.use(
        http.get('/api/accounts', () =>
          HttpResponse.json([{ ...seedCheckingAccount, institutionId: BUILT_IN_INSTITUTION_ID }]),
        ),
      )
      renderPage()

      expect((await findCard(seedCheckingAccount.name)).getByText('Checking')).toBeInTheDocument()
    })

    it('links the card to the account page', async () => {
      renderPage()

      expect(await screen.findByRole('link', { name: seedCheckingAccount.name })).toHaveAttribute(
        'href',
        `/accounts/${seedCheckingAccount.id}`,
      )
    })

    it('offers Edit, Close and Delete in the card menu', async () => {
      const user = userEvent.setup({ delay: null })
      renderPage()

      const menu = await openMenu(user, seedCheckingAccount.name)

      expect(
        within(menu)
          .getAllByRole('menuitem')
          .map((item) => item.textContent),
      ).toEqual(['Edit', 'Close', 'Delete'])
    })
  })

  it('adds a new account with the create form', async () => {
    const user = userEvent.setup({ delay: null })
    renderPage()
    await screen.findByText(seedAccounts.find((a) => !a.closed)!.name)
    await openAddDialog(user)
    await screen.findByDisplayValue('No institution')

    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'New Wallet')
    await user.click(screen.getByRole('button', { name: 'Add' }))

    expect(await screen.findByText('New Wallet')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('shows the institution of each account by name', async () => {
    renderPage()
    const openAccount = seedAccounts.find((a) => !a.closed)!
    await screen.findByText(openAccount.name)

    expect(
      (await findCard(openAccount.name)).getByText(
        `${institutionName(openAccount.institutionId)} · Checking`,
      ),
    ).toBeInTheDocument()
  })

  it('shows a retryable notice instead of raw ids when the institutions cannot be loaded', async () => {
    server.use(http.get('/api/institutions', () => new HttpResponse(null, { status: 500 })))
    renderPage()

    expect((await screen.findAllByText(/Could not load data/)).length).toBeGreaterThan(0)
    expect(screen.queryByText(seedCheckingAccount.name)).not.toBeInTheDocument()
  })

  it('preselects "No institution" in the add form and sends its id', async () => {
    const user = userEvent.setup({ delay: null })
    const sent = captureCreateBody()
    renderPage()
    await screen.findByText(seedAccounts.find((a) => !a.closed)!.name)
    await openAddDialog(user)

    expect(await screen.findByDisplayValue('No institution')).toBeInTheDocument()
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'New Wallet')
    await user.click(screen.getByRole('button', { name: 'Add' }))

    await waitFor(() =>
      expect(sent.body).toMatchObject({
        name: 'New Wallet',
        institutionId: BUILT_IN_INSTITUTION_ID,
      }),
    )
    expect(await screen.findByText('New Wallet')).toBeInTheDocument()
    // The dialog closes; reopening it starts from the default for the next account.
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await openAddDialog(user)
    expect(await screen.findByDisplayValue('No institution')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('')
  })

  it('adds an account at the institution picked in the add form', async () => {
    const user = userEvent.setup({ delay: null })
    const sent = captureCreateBody()
    renderPage()
    await openAddDialog(user)
    await screen.findByDisplayValue('No institution')

    await user.click(screen.getByRole('combobox', { name: 'Institution' }))
    await user.click(await screen.findByRole('option', { name: 'Nubank' }))
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Nu Wallet')
    await user.click(screen.getByRole('button', { name: 'Add' }))

    await waitFor(() => expect(sent.body).toMatchObject({ institutionId: 'inst-2' }))
    expect((await findCard('Nu Wallet')).getByText('Nubank · Checking')).toBeInTheDocument()
  })

  it('creates an institution inline from the add form and assigns it to the new account', async () => {
    const user = userEvent.setup({ delay: null })
    const sent = captureCreateBody()
    renderPage()
    await openAddDialog(user)
    await screen.findByDisplayValue('No institution')

    const picker = screen.getByRole('combobox', { name: 'Institution' })
    await user.click(picker)
    await user.clear(picker)
    await user.type(picker, 'Inter')
    await user.click(await screen.findByRole('option', { name: 'Add “Inter”' }))
    await screen.findByDisplayValue('Inter')
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Inter Account')
    await user.click(screen.getByRole('button', { name: 'Add' }))

    await waitFor(() => expect(sent.body).toMatchObject({ institutionId: 'inst-new' }))
    // The list column resolves the brand-new institution, not a raw id.
    expect((await findCard('Inter Account')).getByText('Inter · Checking')).toBeInTheDocument()
  })

  it('closes an account after confirming the dialog', async () => {
    const user = userEvent.setup({ delay: null })
    renderPage()
    const openAccount = seedAccounts.find((a) => !a.closed)!
    await screen.findByText(openAccount.name)

    await menuAction(user, openAccount.name, 'Close')

    expect(await screen.findByText(/not reversible/)).toBeInTheDocument()
    expect(screen.getByText('Its recurring templates stop.')).toBeInTheDocument()
    expect(screen.queryByText(/recurring bills/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Close account' }))

    await waitFor(() => expect(screen.queryByText(openAccount.name)).not.toBeInTheDocument())
  })

  it('cancelling the close dialog leaves the account untouched', async () => {
    const user = userEvent.setup({ delay: null })
    renderPage()
    const openAccount = seedAccounts.find((a) => !a.closed)!
    await screen.findByText(openAccount.name)

    await menuAction(user, openAccount.name, 'Close')
    await screen.findByText(/not reversible/)
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    await waitFor(() => expect(screen.queryByText(/not reversible/)).not.toBeInTheDocument())
    expect(screen.getByText(openAccount.name)).toBeInTheDocument()
  })

  it('shows the error inside the close confirmation, which stays open, when closing fails', async () => {
    server.use(accountAlreadyClosedConflictHandler)
    const user = userEvent.setup({ delay: null })
    renderPage()
    const openAccount = seedAccounts.find((a) => !a.closed)!
    await screen.findByText(openAccount.name)

    await menuAction(user, openAccount.name, 'Close')
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Close account' }))

    // The backend sends no message text, so the client supplies one covering the 409 cases.
    expect(
      await within(dialog).findByText(
        resolveErrorMessage('urn:my-finances:error:account-already-closed'),
      ),
    ).toBeInTheDocument()
    expect(dialog).toBeInTheDocument()
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    expect(screen.getByText(openAccount.name)).toBeInTheDocument()
  })

  it('Cancel after a refused close leaves no old error in the next confirmation', async () => {
    server.use(accountAlreadyClosedConflictHandler)
    const user = userEvent.setup({ delay: null })
    renderPage()
    const openAccount = seedAccounts.find((a) => !a.closed)!
    await screen.findByText(openAccount.name)
    const message = resolveErrorMessage('urn:my-finances:error:account-already-closed')
    await menuAction(user, openAccount.name, 'Close')
    const closeDialog = await screen.findByRole('dialog')
    await user.click(within(closeDialog).getByRole('button', { name: 'Close account' }))
    await within(closeDialog).findByText(message)

    await user.click(within(closeDialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.queryByText(message)).not.toBeInTheDocument()
    await menuAction(user, openAccount.name, 'Delete')

    const deleteDialog = await screen.findByRole('dialog')
    expect(within(deleteDialog).queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByText(message)).not.toBeInTheDocument()
  })

  it('deletes an account without history after confirming, warning about net worth', async () => {
    const user = userEvent.setup({ delay: null })
    renderPage()
    const closedAccount = seedAccounts.find((a) => a.closed)!
    await screen.findByText(seedAccounts.find((a) => !a.closed)!.name)
    await showClosed(user)

    await menuAction(user, closedAccount.name, 'Delete')

    expect(await screen.findByText('Past net worth will change.')).toBeInTheDocument()
    expect(screen.queryByText(/opening date/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Delete account' }))

    await waitFor(() => expect(screen.queryByText(closedAccount.name)).not.toBeInTheDocument())
  })

  it('says nothing about past net worth for an account with no opening balance', async () => {
    const empty = { ...seedAccounts.find((a) => !a.closed)!, openingBalance: 0 }
    server.use(http.get('/api/accounts', () => HttpResponse.json([empty])))
    const user = userEvent.setup({ delay: null })
    renderPage()
    await screen.findByText(empty.name)

    await menuAction(user, empty.name, 'Delete')

    await screen.findByText(/permanently removes/)
    expect(screen.queryByText('Past net worth will change.')).not.toBeInTheDocument()
  })

  it('cancelling the delete dialog leaves the account untouched', async () => {
    const user = userEvent.setup({ delay: null })
    renderPage()
    const openAccount = seedAccounts.find((a) => !a.closed)!
    await screen.findByText(openAccount.name)

    await menuAction(user, openAccount.name, 'Delete')
    await screen.findByText(/permanently removes/)
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    await waitFor(() => expect(screen.queryByText(/permanently removes/)).not.toBeInTheDocument())
    expect(screen.getByText(openAccount.name)).toBeInTheDocument()
  })

  it('tells the user to close the account when it has history', async () => {
    const user = userEvent.setup({ delay: null })
    renderPage()
    const openAccount = seedAccounts.find((a) => !a.closed)!
    await screen.findByText(openAccount.name)

    await menuAction(user, openAccount.name, 'Delete')
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Delete account' }))

    expect(
      await within(dialog).findByText(
        resolveErrorMessage('urn:my-finances:error:account-has-history'),
      ),
    ).toBeInTheDocument()
    expect(dialog).toBeInTheDocument()
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    expect(screen.getByText(openAccount.name)).toBeInTheDocument()
  })

  it('shows the opening balance fields for every type except Investment', async () => {
    const user = userEvent.setup({ delay: null })
    renderPage()
    await screen.findByText(seedAccounts.find((a) => !a.closed)!.name)
    await openAddDialog(user)

    expect(screen.getByLabelText(/^Opening Balance( \*)?$/)).toBeInTheDocument()
    expect(pickerField('Opening Balance Date')).toBeInTheDocument()

    await user.click(screen.getByRole('combobox', { name: 'Account type' }))
    await user.click(await screen.findByRole('option', { name: 'Investment' }))

    expect(screen.queryByLabelText(/^Opening Balance( \*)?$/)).not.toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Opening Balance Date' })).not.toBeInTheDocument()

    // Switching back brings them back.
    await user.click(screen.getByRole('combobox', { name: 'Account type' }))
    await user.click(await screen.findByRole('option', { name: 'Savings' }))
    expect(screen.getByLabelText(/^Opening Balance( \*)?$/)).toBeInTheDocument()
  })

  it('creates an investment account without opening balance or date', async () => {
    const user = userEvent.setup({ delay: null })
    const sent = captureCreateBody()
    renderPage()
    await screen.findByText(seedAccounts.find((a) => !a.closed)!.name)
    await openAddDialog(user)
    await screen.findByDisplayValue('No institution')

    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'XP Investimentos')
    await user.click(screen.getByRole('combobox', { name: 'Account type' }))
    await user.click(await screen.findByRole('option', { name: 'Investment' }))
    await user.click(screen.getByRole('button', { name: 'Add' }))

    await waitFor(() =>
      expect(sent.body).toEqual({
        name: 'XP Investimentos',
        institutionId: BUILT_IN_INSTITUTION_ID,
        type: 'INVESTMENT',
      }),
    )
  })

  it('still sends the opening balance and date for a non-investment account', async () => {
    const user = userEvent.setup({ delay: null })
    const sent = captureCreateBody()
    renderPage()
    await screen.findByText(seedAccounts.find((a) => !a.closed)!.name)
    await openAddDialog(user)
    await screen.findByDisplayValue('No institution')

    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Cash')
    await user.click(screen.getByRole('button', { name: 'Add' }))

    await waitFor(() =>
      expect(sent.body).toMatchObject({
        type: 'CHECKING',
        openingBalance: 0,
        openingBalanceDate: expect.stringMatching(/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/) as string,
      }),
    )
  })

  it('lists an investment account with its type and a zero balance', async () => {
    server.use(accountsWithInvestmentHandler)
    renderPage()

    const card = await findCard(seedInvestmentAccount.name)
    expect(card.getByText('Nubank · Investment')).toBeInTheDocument()
    expect(card.getByText('0.00')).toBeInTheDocument()
  })
})

describe('AccountsPage local-time defaults', () => {
  beforeEach(() => {
    // 23:30 on 31 March in UTC-3 is already 1 April in UTC.
    vi.stubEnv('TZ', 'America/Sao_Paulo')
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 2, 31, 23, 30))
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
  })

  it('defaults the opening balance date to the local date, not the UTC date', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Add account' }))
    await screen.findByRole('group', { name: 'Opening Balance Date' })
    expect(pickerInput('Opening Balance Date')).toHaveValue(shownAs('2026-03-31'))
  })
})

describe('AccountsPage responsive layout (F021)', () => {
  afterEach(restoreViewport)

  const target = seedCheckingAccount

  it.each([VIEWPORT.mobile, VIEWPORT.tablet, VIEWPORT.desktop])(
    'shows the same cards, and no table or inline input, at %i px',
    async (width) => {
      setViewportWidth(width)
      renderPage()

      const card = await findCard(target.name)
      expect(screen.queryByRole('table')).not.toBeInTheDocument()
      expect(card.getByText(formatMoney(target.balance, 'en'))).toBeInTheDocument()
      expect(screen.queryByRole('textbox', { name: 'Name' })).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Add account' })).toBeInTheDocument()
    },
  )

  describe('on a phone', () => {
    beforeEach(() => setViewportWidth(VIEWPORT.mobile))

    it('Add opens a dialog that creates an account', async () => {
      const user = userEvent.setup({ delay: null })
      renderPage()
      await findCard(target.name)

      await openAddDialog(user)

      await screen.findByDisplayValue('No institution')
      await user.type(screen.getByRole('textbox', { name: 'Name' }), 'New Wallet')
      await user.click(screen.getByRole('button', { name: 'Add' }))

      expect(await screen.findByText('New Wallet')).toBeInTheDocument()
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    })

    it('shows a create error inside the open dialog', async () => {
      server.use(accountCreateConflictHandler)
      const user = userEvent.setup({ delay: null })
      renderPage()
      await findCard(target.name)

      const dialog = await openAddDialog(user)
      await screen.findByDisplayValue('No institution')
      await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'New Wallet')
      await user.click(within(dialog).getByRole('button', { name: 'Add' }))

      expect(
        await within(dialog).findByText(
          resolveErrorMessage('urn:my-finances:error:account-name-already-exists'),
        ),
      ).toBeInTheDocument()
      expect(screen.getByRole('dialog')).toBeInTheDocument()
    })

    it('Edit opens a dialog with the name and institution, and saves them', async () => {
      const user = userEvent.setup({ delay: null })
      renderPage()
      await menuAction(user, target.name, 'Edit')

      const dialog = await screen.findByRole('dialog')
      expect(within(dialog).getByText('Edit account')).toBeInTheDocument()
      // Same two fields as the inline row, prefilled; the card itself shows no inputs.
      const name = within(dialog).getByRole('textbox', { name: 'Name' })
      expect(name).toHaveValue(target.name)
      expect(within(dialog).getAllByRole('textbox')).toHaveLength(1)
      expect(within(dialog).getByRole('combobox', { name: 'Institution' })).toHaveValue(
        institutionName(target.institutionId),
      )
      await user.clear(name)
      await user.type(name, 'Renamed Account')
      await user.click(within(dialog).getByRole('combobox', { name: 'Institution' }))
      await user.click(await screen.findByRole('option', { name: 'Nubank' }))
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))

      expect(await screen.findByText('Renamed Account')).toBeInTheDocument()
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect((await findCard('Renamed Account')).getByText('Nubank · Checking')).toBeInTheDocument()
    })

    it('does not save an empty name from the edit dialog', async () => {
      const user = userEvent.setup({ delay: null })
      renderPage()
      await menuAction(user, target.name, 'Edit')

      const dialog = await screen.findByRole('dialog')
      await user.clear(within(dialog).getByRole('textbox', { name: 'Name' }))

      expect(within(dialog).getByRole('button', { name: 'Save changes' })).toBeDisabled()
    })

    it('shows an edit error inside the dialog, which stays open', async () => {
      server.use(accountEditConflictHandler)
      const user = userEvent.setup({ delay: null })
      renderPage()
      await menuAction(user, target.name, 'Edit')

      const dialog = await screen.findByRole('dialog')
      await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), ' 2')
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))

      expect(
        await within(dialog).findByText(
          resolveErrorMessage('urn:my-finances:error:account-name-already-exists'),
        ),
      ).toBeInTheDocument()
    })

    it('Cancel closes the edit dialog without saving', async () => {
      const user = userEvent.setup({ delay: null })
      renderPage()
      await menuAction(user, target.name, 'Edit')

      const dialog = await screen.findByRole('dialog')
      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(screen.getByText(target.name)).toBeInTheDocument()
    })

    it('asks for confirmation before deleting', async () => {
      const user = userEvent.setup({ delay: null })
      renderPage()

      await menuAction(user, target.name, 'Delete')

      expect(await screen.findByText(/permanently removes/)).toBeInTheDocument()
    })
  })
})

describe('AccountsPage closed accounts', () => {
  const closed = seedAccounts.find((a) => a.closed)!

  it('cannot close a closed account again, but can delete it', async () => {
    const user = userEvent.setup({ delay: null })
    renderPage()
    await screen.findByText(seedCheckingAccount.name)
    await showClosed(user)

    const menu = await openMenu(user, closed.name)

    expect(within(menu).getByRole('menuitem', { name: 'Close' })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
    expect(within(menu).getByRole('menuitem', { name: 'Delete' })).not.toHaveAttribute(
      'aria-disabled',
    )
  })

  describe('load states', () => {
    expectLoadStates({
      render: renderPage,
      url: '/api/accounts',
      successBody: seedAccounts,
      loadedText: seedCheckingAccount.name,
    })
  })
})
