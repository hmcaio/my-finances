import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { server } from '../../mocks/server'
import { ledgerRecurringMonthHandler, seedLedgerRecurring } from '../../mocks/handlers/ledger'
import {
  NO_FUEL_DETAILS,
  seedGroceriesTransaction,
  transactions,
} from '../../mocks/handlers/transactions'
import { restoreViewport, setViewportWidth, VIEWPORT } from '../../test/utils/viewport'
import { findEntry, renderLedger, summaryCard } from './LedgerPage.testSupport'

/** A transaction confirmed from the seeded Rent template, among January's seeded rows. */
function addConfirmedRent() {
  transactions.add({
    ...seedGroceriesTransaction,
    ...NO_FUEL_DETAILS,
    id: 'txn-rent',
    date: '2026-01-08',
    amount: 1500,
    description: 'Rent',
    recurringTemplateVersionId: 'rtv-1',
  })
}

/** Records every list request and leaves the answer to the default handler. */
function recordLedgerRequests() {
  const requests: URLSearchParams[] = []
  server.use(
    http.get('/api/ledger', ({ request }) => {
      requests.push(new URL(request.url).searchParams)
      return undefined
    }),
  )
  return requests
}

const section = () => screen.getByRole('region', { name: 'Recurring' })
const querySection = () => screen.queryByRole('region', { name: 'Recurring' })
const list = () => screen.getByRole('group', { name: 'Ledger' })

describe('LedgerPage, recurring section', () => {
  beforeEach(() => setViewportWidth(VIEWPORT.desktop))
  afterEach(restoreViewport)

  it('asks for it in month mode and takes the confirmed rows out of the list', async () => {
    addConfirmedRent()
    const requests = recordLedgerRequests()
    renderLedger()

    await screen.findByText('Rent')

    expect(requests[0].get('recurring')).toBe('true')
    expect(within(section()).getByText('Rent')).toBeInTheDocument()
    expect(within(list()).queryByText('Rent')).not.toBeInTheDocument()
    expect(within(list()).getByText('Weekly groceries')).toBeInTheDocument()
    // The summary still counts it.
    expect(within(summaryCard()).getByText('− 1,542.50')).toBeInTheDocument()
  })

  it('sends no flag over a range and keeps the row in the list, with the recurring icon', async () => {
    addConfirmedRent()
    const requests = recordLedgerRequests()
    renderLedger('/ledger?scope=range&from=2026-01-01&to=2026-01-31')

    const rent = await findEntry('Rent')

    expect(requests[0].has('recurring')).toBe(false)
    expect(querySection()).not.toBeInTheDocument()
    expect(rent.getByRole('img', { name: 'Recurring' })).toBeInTheDocument()
    const groceries = await findEntry('Weekly groceries')
    expect(groceries.queryByRole('img', { name: 'Recurring' })).not.toBeInTheDocument()
  })

  it('confirms a pending row in place', async () => {
    const user = userEvent.setup()
    renderLedger('/ledger?month=2026-03')
    await screen.findByRole('region', { name: 'Recurring' })

    await user.click(within(section()).getByRole('button', { name: 'Confirm occurrence' }))
    const dialog = within(await screen.findByRole('dialog'))
    await user.click(dialog.getByRole('combobox', { name: 'Payment Method' }))
    await user.click(await screen.findByRole('option', { name: 'Debit Card' }))
    await user.click(dialog.getByRole('button', { name: 'Confirm' }))

    expect(await screen.findByText('1 of 1 confirmed: − 1,500.00')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(within(section()).getByText('Confirmed')).toBeInTheDocument()
    // Expenses and net both.
    expect(within(summaryCard()).getAllByText('− 1,500.00')).toHaveLength(2)
  })

  it('drops a dismissed row, and the section with it', async () => {
    const user = userEvent.setup()
    renderLedger('/ledger?month=2026-03')
    await screen.findByRole('region', { name: 'Recurring' })

    await user.click(within(section()).getByRole('button', { name: 'Dismiss occurrence' }))
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Dismiss' }),
    )

    await waitFor(() => expect(querySection()).not.toBeInTheDocument())
  })

  it('deletes a confirmed row from the section', async () => {
    const user = userEvent.setup()
    addConfirmedRent()
    renderLedger()
    await screen.findByText('Rent')

    await user.click(within(section()).getByRole('button', { name: 'Actions for Rent' }))
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }))
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete transaction' }),
    )

    await waitFor(() => expect(querySection()).not.toBeInTheDocument())
  })

  it('does not call a month empty when all its rows are recurring', async () => {
    server.use(ledgerRecurringMonthHandler)
    renderLedger('/ledger?month=2026-02&q=r')

    await screen.findByRole('region', { name: 'Recurring' })

    expect(screen.queryByText('No matches in this period.')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Search all time' })).not.toBeInTheDocument()
  })

  it('does not call a month empty when the section holds only rows still to come', async () => {
    renderLedger('/ledger?month=2026-03')

    await screen.findByRole('region', { name: 'Recurring' })

    expect(screen.queryByText('No transactions or transfers found.')).not.toBeInTheDocument()
  })

  it('keeps Search all time when a search matches only rows still to come', async () => {
    renderLedger('/ledger?month=2026-03&q=rent')

    await screen.findByRole('region', { name: 'Recurring' })

    expect(screen.queryByText('No matches in this period.')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Search all time' })).toBeInTheDocument()
  })

  it('keeps Retry when a lookup fails in a month whose rows are all recurring', async () => {
    server.use(
      ledgerRecurringMonthHandler,
      http.get('/api/accounts', () => new HttpResponse(null, { status: 500 })),
    )
    renderLedger('/ledger?month=2026-02')

    expect(await screen.findByRole('button', { name: 'Retry' })).toBeInTheDocument()
  })

  it('counts the rows of the section in the truncation notice', async () => {
    server.use(
      http.get('/api/ledger', () =>
        HttpResponse.json({
          entries: [],
          summary: { income: 0, expense: 1500, net: -1500 },
          truncated: true,
          dayTotals: [],
          recurring: seedLedgerRecurring,
        }),
      ),
    )
    renderLedger('/ledger?month=2026-02')

    expect(await screen.findByText(/Showing the newest 1 entries/)).toBeInTheDocument()
  })
})
