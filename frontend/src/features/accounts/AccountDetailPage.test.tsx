import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { Route, Routes, useLocation } from 'react-router-dom'
import { server } from '../../mocks/server'
import {
  seedAccounts,
  seedCheckingAccount,
  seedInvestmentAccount,
} from '../../mocks/handlers/accounts'
import { BUILT_IN_INSTITUTION_ID, seedInstitutions } from '../../mocks/handlers/institutions'
import { seedGroceriesTransaction } from '../../mocks/handlers/transactions'
import { seedCreditCardPaymentTransfer } from '../../mocks/handlers/transfers'
import { expectUpLink } from '../../test/contracts/upLink'
import { renderWithRouter } from '../../test/utils/testUtils'
import { formatDate, formatMoney } from '../../i18n/format'
import { AccountDetailPage } from './AccountDetailPage'

function LocationProbe() {
  const { pathname, search } = useLocation()
  return <p data-testid="location">{pathname + search}</p>
}

function renderDetail(id: string, query = '') {
  return renderWithRouter(
    <>
      <Routes>
        <Route path="/accounts/:id" element={<AccountDetailPage />} />
        <Route path="/accounts" element={<h1>Accounts list</h1>} />
      </Routes>
      <LocationProbe />
    </>,
    {
      initialEntries: [`/accounts/${id}${query}`],
    },
  )
}

/** The headline tile named `label`. */
const tile = (label: string) => within(screen.getByRole('group', { name: label }))
const queryTile = (label: string) => screen.queryByRole('group', { name: label })

async function openMenu(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(await screen.findByRole('button', { name: `Actions for ${name}` }))
}

function institutionName(id: string) {
  return seedInstitutions.find((i) => i.id === id)!.name
}

describe('AccountDetailPage', () => {
  beforeEach(() => {
    // The embedded ledger opens on the current month and the seeded rows are all in January 2026:
    // pin the clock there (only Date is faked, so MSW and RTL timers keep running).
    vi.stubEnv('TZ', 'America/Sao_Paulo')
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 0, 15, 12, 0))
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
  })

  it('heads the page with the name, institution, type and status', async () => {
    const account = seedCheckingAccount
    renderDetail(account.id)

    expect(await screen.findByRole('heading', { level: 1, name: account.name })).toBeInTheDocument()
    // The account name itself also contains "Itau", so match the full line.
    expect(
      screen.getByText(`${institutionName(account.institutionId)} · Checking`),
    ).toBeInTheDocument()
    expect(screen.getByText('Open')).toBeInTheDocument()
  })

  it('links up to the accounts list above the title', async () => {
    renderDetail(seedCheckingAccount.id)

    await screen.findByRole('heading', { level: 1, name: seedCheckingAccount.name })
    expectUpLink('Accounts', '/accounts')
  })

  it('keeps the up link on the page of an unknown account', async () => {
    renderDetail('missing')

    await screen.findByText('Account not found.')
    expect(screen.getByRole('link', { name: 'Back to Accounts' })).toHaveAttribute(
      'href',
      '/accounts',
    )
  })

  it('shows the built-in row for an account with no institution', async () => {
    const account = { ...seedCheckingAccount, institutionId: BUILT_IN_INSTITUTION_ID }
    server.use(http.get(`/api/accounts/${account.id}`, () => HttpResponse.json(account)))
    renderDetail(account.id)

    expect(await screen.findByText(`No institution · Checking`)).toBeInTheDocument()
  })

  it('shows an error when the institutions cannot be loaded', async () => {
    server.use(http.get('/api/institutions', () => new HttpResponse(null, { status: 500 })))
    renderDetail(seedCheckingAccount.id)

    // No conflictMessage applies to a GET, and the backend sends no body here, so this is
    // apiError.ts's own generic `toApiError` fallback ("Request failed with status ${status}") -
    // not Axios's literal default wording (which reads "status code", not "status").
    expect(
      await screen.findByText(/^Request failed with status 500 - request ID [A-Za-z0-9-]+$/),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('heading', { name: seedCheckingAccount.name }),
    ).not.toBeInTheDocument()
  })

  it('embeds one read-only ledger section scoped to this account, transactions and transfers together', async () => {
    const account = seedCheckingAccount
    renderDetail(account.id)

    await screen.findByRole('heading', { name: account.name })

    expect(screen.getByRole('heading', { name: 'Transactions & transfers' })).toBeInTheDocument()
    expect(await screen.findByText(seedGroceriesTransaction.description)).toBeInTheDocument()
    expect(await screen.findByText(seedCreditCardPaymentTransfer.description)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View in Ledger' })).toHaveAttribute(
      'href',
      `/ledger?account=${account.id}&month=2026-01`,
    )
    // One menu holds every action; no button beside it.
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
  })

  it('reads the month from the address and writes it back', async () => {
    const user = userEvent.setup({ delay: null })
    renderDetail(seedCheckingAccount.id, '?month=2025-11')

    const view = await screen.findByRole('link', { name: 'View in Ledger' })
    expect(view).toHaveAttribute('href', `/ledger?account=acct-1&month=2025-11`)

    await user.click(screen.getByRole('button', { name: 'Next month' }))

    expect(screen.getByTestId('location')).toHaveTextContent('/accounts/acct-1?month=2025-12')
    expect(view).toHaveAttribute('href', `/ledger?account=acct-1&month=2025-12`)
  })

  it('shows the current month when the address holds no valid one', async () => {
    renderDetail(seedCheckingAccount.id, '?month=2025-13')

    expect(await screen.findByRole('link', { name: 'View in Ledger' })).toHaveAttribute(
      'href',
      `/ledger?account=acct-1&month=2026-01`,
    )
  })

  it('shows an error message for an unknown account', async () => {
    renderDetail('acct-does-not-exist')

    expect(await screen.findByText('Account not found.')).toBeInTheDocument()
  })

  it('shows a loading skeleton only when the account fetch is slow', async () => {
    const account = seedCheckingAccount
    server.use(
      http.get(`/api/accounts/${account.id}`, async () => {
        await delay(400)
        return HttpResponse.json(account)
      }),
    )
    renderDetail(account.id)

    expect(await screen.findByRole('status', { name: 'Loading account' })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: account.name })).toBeInTheDocument()
    expect(screen.queryByRole('status', { name: 'Loading account' })).not.toBeInTheDocument()
  })

  it.each([
    [seedCheckingAccount, 'Balance'],
    [seedAccounts.find((a) => a.type === 'CREDIT_CARD')!, 'Owed'],
  ])('labels the figure of $name "$1" and shows its opening balance', async (account, label) => {
    renderDetail(account.id)

    await screen.findByRole('heading', { level: 1, name: account.name })
    expect(tile(label).getByText(formatMoney(account.balance, 'en'))).toBeInTheDocument()
    expect(
      tile('Opening balance').getByText(formatMoney(account.openingBalance!, 'en')),
    ).toBeInTheDocument()
    expect(
      tile('Opening balance').getByText(`On ${formatDate(account.openingBalanceDate!, 'en')}`),
    ).toBeInTheDocument()
    expect(queryTile('Closed on')).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Products' })).not.toBeInTheDocument()
  })

  it.each([
    ['en', 'Closed on', 'Jan 01, 2026', 'Closed'],
    ['pt-BR', 'Encerrada em', '01 de jan. de 2026', 'Encerrada'],
  ])('dates the closing of a closed account in %s', async (locale, label, date, chip) => {
    localStorage.setItem('my-finances:locale', locale)
    renderDetail(seedAccounts.find((a) => a.closed)!.id)

    expect(await screen.findByRole('group', { name: label })).toHaveTextContent(date)
    expect(screen.getByText(chip)).toBeInTheDocument()
  })

  it('shows what an INVESTMENT account holds, with no opening balance and no month strip', async () => {
    renderDetail(seedInvestmentAccount.id)

    expect(
      await screen.findByRole('heading', { level: 1, name: seedInvestmentAccount.name }),
    ).toBeInTheDocument()
    expect(tile('Invested').getByText('0.00')).toBeInTheDocument()
    // A count and a maximum of the open holdings the snapshot sheet lists.
    expect(
      await tile('Invested').findByText('2 open holdings · latest snapshot Aug 05, 2026'),
    ).toBeInTheDocument()
    expect(queryTile('Opening balance')).not.toBeInTheDocument()

    expect(screen.getByRole('heading', { level: 2, name: 'Products' })).toBeInTheDocument()
    const rows = await screen.findAllByRole('listitem')
    expect(rows).toHaveLength(2)
    for (const row of rows) {
      expect(within(row).getByRole('link')).toHaveAttribute(
        'href',
        expect.stringMatching(/^\/investment-products\/iprod-/),
      )
    }
    expect(screen.getByRole('button', { name: '+ Add product' })).toBeInTheDocument()

    expect(screen.getByRole('link', { name: 'View in Ledger' })).toBeInTheDocument()
    expect(screen.queryByText('Income')).not.toBeInTheDocument()
    expect(screen.queryByText('Net')).not.toBeInTheDocument()
  })

  it('flags the product rows that need a snapshot', async () => {
    server.use(
      http.get('/api/investment-snapshot-sheet', () =>
        HttpResponse.json([
          {
            holdingId: 'h-1',
            productId: 'iprod-selic',
            productName: 'Tesouro Selic 2029',
            ticker: null,
            accountId: seedInvestmentAccount.id,
            accountName: seedInvestmentAccount.name,
            latestSnapshot: { date: '2025-10-02', balance: 1265.9 },
            needsSnapshot: true,
          },
          {
            holdingId: 'h-2',
            productId: 'iprod-btc',
            productName: 'Bitcoin',
            ticker: null,
            accountId: 'another-account',
            accountName: 'Another broker',
            latestSnapshot: null,
            needsSnapshot: false,
          },
        ]),
      ),
    )
    renderDetail(seedInvestmentAccount.id)

    const rows = await screen.findAllByRole('listitem')
    expect(rows).toHaveLength(1)
    expect(within(rows[0]).getByText('1,265.90')).toBeInTheDocument()
    expect(within(rows[0]).getByText('Oct 02, 2025 · Needs snapshot')).toBeInTheDocument()
    expect(
      await tile('Invested').findByText('1 open holding · latest snapshot Oct 02, 2025'),
    ).toBeInTheDocument()
  })

  it('edits the account from the menu', async () => {
    const user = userEvent.setup({ delay: null })
    renderDetail(seedCheckingAccount.id)
    await openMenu(user, seedCheckingAccount.name)

    await user.click(screen.getByRole('menuitem', { name: 'Edit' }))

    const dialog = within(screen.getByRole('dialog', { name: 'Edit account' }))
    const name = dialog.getByLabelText(/^Name( \*)?$/)
    await user.clear(name)
    await user.type(name, 'Renamed')
    await user.click(dialog.getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Renamed' })).toBeInTheDocument()
  })

  it('deletes from the menu after a confirmation and goes to the accounts list', async () => {
    const user = userEvent.setup({ delay: null })
    // The one seeded account with no history (ADR 0017).
    const account = seedAccounts.find((a) => a.closed)!
    renderDetail(account.id)
    await openMenu(user, account.name)
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }))

    const dialog = within(screen.getByRole('dialog'))
    expect(dialog.getByText('Past net worth will change.')).toBeInTheDocument()
    await user.click(dialog.getByRole('button', { name: 'Delete account' }))

    expect(await screen.findByRole('heading', { name: 'Accounts list' })).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/accounts')
  })
})
