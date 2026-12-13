import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { server } from '../../mocks/server'
import { seedAccounts } from '../../mocks/handlers/accounts'
import { seedGroceriesTransaction } from '../../mocks/handlers/transactions'
import {
  seedBitcoinBuyTransfer,
  seedCreditCardPaymentTransfer,
} from '../../mocks/handlers/transfers'
import { expectLoadStates } from '../../test/contracts/loadStates'
import { restoreViewport, setViewportWidth, VIEWPORT } from '../../test/utils/viewport'
import { pickerInput, setPicker, shownAs } from '../../test/utils/pickers'
import { renderLedger, url, findEntry, summaryCard } from './LedgerPage.testSupport'

/** The text of every ledger row, in document order. */
function rowTexts() {
  return within(screen.getByRole('group', { name: 'Ledger' }))
    .getAllByRole('listitem')
    .map((row) => row.textContent ?? '')
}

describe('LedgerPage', () => {
  // jsdom has no viewport, which MUI treats as the tablet band: pin the desktop layout.
  beforeEach(() => setViewportWidth(VIEWPORT.desktop))
  afterEach(restoreViewport)

  it('lists the month interleaved newest first, with the summary of the whole scope', async () => {
    renderLedger()

    await screen.findByText(seedGroceriesTransaction.description)
    const rows = rowTexts()
    expect(rows).toHaveLength(4)
    const days = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(days).toHaveLength(4)
    // The year shows or not depending on the day the suite runs.
    for (const [i, day] of ['Jan 25', 'Jan 20', 'Jan 10', 'Jan 5'].entries()) {
      expect(days[i]).toContain(day)
    }

    const summary = screen.getByRole('group', { name: 'Summary of this period' })
    expect(within(summary).getByText('+ 3,000.00')).toBeInTheDocument()
    expect(within(summary).getByText('− 42.50')).toBeInTheDocument()
    expect(within(summary).getByText('+ 2,957.50')).toBeInTheDocument()
    expect(within(summary).getByText('Transfers not counted')).toBeInTheDocument()
  })

  it('marks income with +, expense with −, and a transfer unsigned', async () => {
    renderLedger()
    await screen.findByText(seedGroceriesTransaction.description)

    const income = await findEntry('Monthly salary deposit')
    expect(income.getByRole('img', { name: 'Income' })).toBeInTheDocument()
    expect(income.getByText('+ 3,000.00')).toBeInTheDocument()
    const expense = await findEntry(seedGroceriesTransaction.description)
    expect(expense.getByRole('img', { name: 'Expense' })).toBeInTheDocument()
    expect(expense.getByText('− 42.50')).toBeInTheDocument()
    const transfer = await findEntry(seedCreditCardPaymentTransfer.description)
    expect(transfer.getByRole('img', { name: 'Transfer' })).toBeInTheDocument()
    expect(transfer.getByText('200.00')).toBeInTheDocument()
    expect(transfer.getByText('Itau Checking → Nubank Credit Card')).toBeInTheDocument()
  })

  describe('current month default', () => {
    beforeEach(() => {
      // 23:30 on 31 March in UTC-3 is already April in UTC: the default must be the local month.
      vi.stubEnv('TZ', 'America/Sao_Paulo')
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date(2026, 2, 31, 23, 30))
    })
    afterEach(() => {
      vi.useRealTimers()
      vi.unstubAllEnvs()
    })

    it('opens on the current local month', async () => {
      renderLedger('/ledger')

      await screen.findByRole('group', { name: 'Month' })
      expect(pickerInput('Month')).toHaveValue(shownAs('2026-03'))
      // March's only row is the pending rent, so the month is loaded once the section is up.
      expect(await screen.findByRole('region', { name: 'Recurring' })).toBeInTheDocument()
    })
  })

  describe('month navigation', () => {
    it('steps with the arrows, updating the list, the summary and the URL', async () => {
      const user = userEvent.setup({ delay: null })
      renderLedger()
      await screen.findByText(seedGroceriesTransaction.description)

      await user.click(screen.getByRole('button', { name: 'Next month' }))

      expect(url()).toBe('/ledger?month=2026-02')
      expect(pickerInput('Month')).toHaveValue(shownAs('2026-02'))
      expect(await screen.findByText('No transactions or transfers found.')).toBeInTheDocument()
      const summary = screen.getByRole('group', { name: 'Summary of this period' })
      expect(within(summary).getAllByText('0.00')).toHaveLength(3)

      await user.click(screen.getByRole('button', { name: 'Previous month' }))
      await user.click(screen.getByRole('button', { name: 'Previous month' }))

      expect(url()).toBe('/ledger?month=2025-12')
    })

    it('rolls the year over and allows future months', async () => {
      const user = userEvent.setup({ delay: null })
      renderLedger('/ledger?month=2026-12')

      await user.click(await screen.findByRole('button', { name: 'Next month' }))

      expect(url()).toBe('/ledger?month=2027-01')
    })

    it('follows a month picked in the picker', async () => {
      renderLedger()
      await screen.findByText(seedGroceriesTransaction.description)

      setPicker('Month', '2031-05')

      expect(url()).toBe('/ledger?month=2031-05')
    })

    it('restores the month from the URL on load', async () => {
      renderLedger('/ledger?month=2026-01&type=expense')

      await screen.findByRole('group', { name: 'Month' })
      expect(pickerInput('Month')).toHaveValue(shownAs('2026-01'))
      expect(await screen.findByText(seedGroceriesTransaction.description)).toBeInTheDocument()
      expect(screen.queryByText('Monthly salary deposit')).not.toBeInTheDocument()
    })

    it('falls back to the current month for an invalid month', async () => {
      renderLedger('/ledger?month=garbage')

      await screen.findByRole('group', { name: 'Month' })
      expect(pickerInput('Month').value).toMatch(/^[A-Z][a-z]+ \d{4}$/)
    })
  })

  describe('range and all time', () => {
    it('switches to a custom range prefilled with the month, and to all time by clearing the dates', async () => {
      const user = userEvent.setup({ delay: null })
      renderLedger()
      await screen.findByText(seedGroceriesTransaction.description)

      await user.click(screen.getByRole('button', { name: 'Range' }))

      expect(url()).toBe('/ledger?scope=range&from=2026-01-01&to=2026-01-31')
      expect(pickerInput('From')).toHaveValue(shownAs('2026-01-01'))
      expect(pickerInput('To')).toHaveValue(shownAs('2026-01-31'))
      expect(screen.queryByRole('button', { name: 'Next month' })).not.toBeInTheDocument()

      setPicker('From', '2026-01-15')
      await waitFor(() =>
        expect(screen.queryByText(seedGroceriesTransaction.description)).toBeNull(),
      )
      expect(url()).toBe('/ledger?scope=range&from=2026-01-15&to=2026-01-31')

      setPicker('From', '')
      setPicker('To', '')

      expect(url()).toBe('/ledger?scope=range')
      // All time: the August Bitcoin trades appear too, and the summary covers the whole history.
      // The trade's description also shows as a "Buy Bitcoin" chip, hence the plural query.
      expect(await screen.findAllByText(seedBitcoinBuyTransfer.description)).not.toHaveLength(0)
      expect(screen.getByText(seedGroceriesTransaction.description)).toBeInTheDocument()
    })

    it('goes back to a month view from the Range toggle', async () => {
      const user = userEvent.setup({ delay: null })
      renderLedger('/ledger?scope=range&from=2026-01-10&to=2026-02-10')
      await screen.findByRole('group', { name: 'From' })

      await user.click(screen.getByRole('button', { name: 'Month' }))

      expect(url()).toBe('/ledger?month=2026-01')
    })
  })

  it('shows the truncation notice while the summary still covers every row', async () => {
    server.use(
      http.get('/api/ledger', () =>
        HttpResponse.json({
          entries: [
            {
              id: 'tx-1',
              type: 'EXPENSE',
              date: '2026-01-05',
              amount: 1,
              description: 'Newest of many',
              additionalNotes: null,
              categoryId: 'cat-1',
              accountId: 'acct-1',
              paymentMethodId: 'pm-1',
              fromAccountId: null,
              toAccountId: null,
              tradeLines: [],
              liters: null,
            },
          ],
          summary: { income: 0, expense: 5000, net: -5000 },
          truncated: true,
          dayTotals: [{ date: '2026-01-05', income: 0, expense: 5000, net: -5000 }],
        }),
      ),
    )
    renderLedger()

    expect(await screen.findByText(/Showing the newest 1 entries/)).toBeInTheDocument()
    const summary = screen.getByRole('group', { name: 'Summary of this period' })
    expect(within(summary).getAllByText('− 5,000.00')).toHaveLength(2)
  })

  expectLoadStates({
    render: () => renderLedger(),
    url: '/api/accounts',
    successBody: seedAccounts,
    loadedText: seedGroceriesTransaction.description,
  })
})

describe('LedgerPage responsive layout', () => {
  afterEach(restoreViewport)

  it.each([VIEWPORT.mobile, VIEWPORT.tablet, VIEWPORT.desktop])(
    'shows the same rows, the month, the summary and the inline filters at %i px',
    async (width) => {
      setViewportWidth(width)
      renderLedger()

      const row = await findEntry(seedGroceriesTransaction.description)
      expect(screen.queryByRole('table')).not.toBeInTheDocument()
      expect(row.getByText('− 42.50')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Next month' })).toBeInTheDocument()
      expect(summaryCard()).toBeInTheDocument()
      expect(screen.getByRole('group', { name: 'Type filter' })).toBeInTheDocument()
      expect(screen.getByRole('combobox', { name: 'Account filter' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Filters' })).not.toBeInTheDocument()
    },
  )
})
