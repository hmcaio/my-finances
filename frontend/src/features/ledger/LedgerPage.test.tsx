import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { Route, Routes, useLocation, useNavigate, type InitialEntry } from 'react-router-dom'
import { server } from '../../mocks/server'
import {
  accountsWithInvestmentHandler,
  seedAccounts,
  seedCheckingAccount,
} from '../../mocks/handlers/accounts'
import {
  seedCategories,
  seedFuelCategory,
  seedGroceriesCategory,
  seedSalaryCategory,
} from '../../mocks/handlers/categories'
import { seedDebitCardPaymentMethod } from '../../mocks/handlers/paymentMethods'
import {
  seedGroceriesTransaction,
  transactionClosedAccountConflictHandler,
  transactions,
} from '../../mocks/handlers/transactions'
import {
  seedBitcoinBuyTransfer,
  seedCreditCardPaymentTransfer,
} from '../../mocks/handlers/transfers'
import { resolveErrorMessage } from '../../test/utils/errorMessages'
import { expectLoadStates } from '../../test/contracts/loadStates'
import { renderWithRouter, selectOption, toggleOptions } from '../../test/utils/testUtils'
import { restoreViewport, setViewportWidth, VIEWPORT } from '../../test/utils/viewport'
import { LedgerPage } from './LedgerPage'
import { pickerInput, setPicker, shownAs } from '../../test/utils/pickers'

/** The seeded rows all fall in January 2026: pin the view to it instead of "this month". */
const JANUARY = '/ledger?month=2026-01'

function LocationProbe() {
  const { pathname, search } = useLocation()
  return <div data-testid="url">{`${pathname}${search}`}</div>
}

function renderLedger(entry: InitialEntry = JANUARY) {
  return renderWithRouter(
    <>
      <Routes>
        <Route path="/ledger" element={<LedgerPage />} />
      </Routes>
      <LocationProbe />
    </>,
    { initialEntries: [entry] },
  )
}

const url = () => screen.getByTestId('url').textContent

/** The text of every ledger row, in document order. */
function rowTexts() {
  return within(screen.getByRole('group', { name: 'Ledger' }))
    .getAllByRole('listitem')
    .map((row) => row.textContent ?? '')
}

async function findEntry(description: string) {
  const title = await screen.findByText(description)
  return within(title.closest('li') as HTMLElement)
}

/** Opens a row's menu and picks one of its actions. */
async function rowAction(
  user: ReturnType<typeof userEvent.setup>,
  description: string,
  action: 'Edit' | 'Delete',
) {
  const row = await findEntry(description)
  await user.click(row.getByRole('button', { name: `Actions for ${description}` }))
  await user.click(await screen.findByRole('menuitem', { name: action }))
}

async function chooseType(user: ReturnType<typeof userEvent.setup>, name: string) {
  const chips = screen.getByRole('group', { name: 'Type filter' })
  await user.click(within(chips).getByRole('button', { name }))
}

const summaryCard = () => screen.getByRole('group', { name: 'Summary of this period' })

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
      expect(await screen.findByText('No transactions or transfers found.')).toBeInTheDocument()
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

  describe('filters', () => {
    it('type Transfer shows only transfers and disables category and payment method', async () => {
      const user = userEvent.setup({ delay: null })
      renderLedger()
      await screen.findByText(seedGroceriesTransaction.description)

      await chooseType(user, 'Transfers')

      expect(url()).toBe('/ledger?month=2026-01&type=transfer')
      await waitFor(() =>
        expect(screen.queryByText(seedGroceriesTransaction.description)).toBeNull(),
      )
      expect(screen.getByText(seedCreditCardPaymentTransfer.description)).toBeInTheDocument()
      expect(screen.getByRole('combobox', { name: 'Category filter' })).toHaveAttribute(
        'aria-disabled',
        'true',
      )
      expect(screen.getByRole('combobox', { name: 'Payment method filter' })).toHaveAttribute(
        'aria-disabled',
        'true',
      )
    })

    it('choosing Transfer clears a category chosen earlier', async () => {
      const user = userEvent.setup({ delay: null })
      renderLedger()
      await screen.findByText(seedGroceriesTransaction.description)
      await toggleOptions(user, 'Category filter', seedGroceriesCategory.name)
      expect(url()).toContain('category=cat-1')

      await chooseType(user, 'Transfers')

      expect(url()).toBe('/ledger?month=2026-01&type=transfer')
    })

    it('a category hides the transfers and the summary covers only that category', async () => {
      const user = userEvent.setup({ delay: null })
      renderLedger()
      await screen.findByText(seedCreditCardPaymentTransfer.description)

      await toggleOptions(user, 'Category filter', seedSalaryCategory.name)

      await waitFor(() =>
        expect(screen.queryByText(seedCreditCardPaymentTransfer.description)).toBeNull(),
      )
      expect(screen.getByText('Monthly salary deposit')).toBeInTheDocument()
      const summary = screen.getByRole('group', { name: 'Summary of this period' })
      // Income and net are both 3,000.00; expense is 0.00 (the groceries are another category).
      expect(within(summary).getAllByText('+ 3,000.00')).toHaveLength(2)
      expect(within(summary).getByText('0.00')).toBeInTheDocument()
    })

    it('offers closed accounts in the account filter, matching either side of a transfer', async () => {
      const user = userEvent.setup({ delay: null })
      renderLedger()
      await screen.findByText(seedGroceriesTransaction.description)
      const closed = seedAccounts.find((a) => a.closed)!

      await user.click(screen.getByRole('combobox', { name: 'Account filter' }))
      expect(await screen.findByRole('option', { name: closed.name })).toBeInTheDocument()
      await user.click(screen.getByRole('option', { name: 'Nubank Credit Card' }))

      await waitFor(() =>
        expect(screen.queryByText(seedGroceriesTransaction.description)).toBeNull(),
      )
      expect(screen.getByText(seedCreditCardPaymentTransfer.description)).toBeInTheDocument()
      expect(screen.getByText('Refund')).toBeInTheDocument()
    })

    it('the Income chip narrows the rows and the summary together', async () => {
      const user = userEvent.setup({ delay: null })
      renderLedger()
      await screen.findByText(seedGroceriesTransaction.description)
      const chips = within(screen.getByRole('group', { name: 'Type filter' }))
      expect(chips.getAllByRole('button').map((chip) => chip.textContent)).toEqual([
        'All',
        'Expenses',
        'Income',
        'Transfers',
      ])
      expect(chips.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true')

      await chooseType(user, 'Income')

      expect(url()).toBe('/ledger?month=2026-01&type=income')
      expect(chips.getByRole('button', { name: 'Income' })).toHaveAttribute('aria-pressed', 'true')
      await waitFor(() =>
        expect(screen.queryByText(seedGroceriesTransaction.description)).toBeNull(),
      )
      await waitFor(() => expect(within(summaryCard()).getByText('0.00')).toBeInTheDocument())
      expect(within(summaryCard()).getAllByText('+ 3,000.00')).toHaveLength(2)

      await chooseType(user, 'All')

      expect(url()).toBe('/ledger?month=2026-01')
    })

    it('names each filter button after what it filters', async () => {
      renderLedger()
      await screen.findByText(seedGroceriesTransaction.description)

      for (const [name, text] of [
        ['Account filter', 'Account: All'],
        ['Category filter', 'Category: All'],
        ['Payment method filter', 'Payment method: All'],
      ]) {
        expect(screen.getByRole('combobox', { name })).toHaveTextContent(text)
      }
    })

    it('Clear filters resets type, account, category, payment method and search but keeps the month', async () => {
      const user = userEvent.setup({ delay: null })
      renderLedger('/ledger?month=2026-01&type=expense&account=acct-1&q=groc')
      await screen.findByText(seedGroceriesTransaction.description)

      await user.click(screen.getByRole('button', { name: 'Clear filters' }))

      expect(url()).toBe('/ledger?month=2026-01')
      expect(await screen.findByText('Monthly salary deposit')).toBeInTheDocument()
      expect(screen.getByRole('textbox', { name: 'Search' })).toHaveValue('')
    })
  })

  describe('multi-select filters (issue #325)', () => {
    it('writes two selected accounts to the URL, and reloading that link restores them', async () => {
      transactions.add({
        ...seedGroceriesTransaction,
        id: 'txn-savings',
        accountId: 'acct-2',
        description: 'Savings interest',
      })
      const user = userEvent.setup({ delay: null })
      const first = renderLedger()
      await screen.findByText(seedGroceriesTransaction.description)

      await toggleOptions(user, 'Account filter', 'Old Savings', 'Nubank Credit Card')

      expect(url()).toBe('/ledger?month=2026-01&account=acct-2&account=acct-3')
      const link = url()!
      first.unmount()
      renderLedger(link)

      expect(await screen.findByText('Savings interest')).toBeInTheDocument()
      expect(screen.getByText(seedCreditCardPaymentTransfer.description)).toBeInTheDocument()
      expect(screen.queryByText(seedGroceriesTransaction.description)).not.toBeInTheDocument()
      expect(screen.getByRole('combobox', { name: 'Account filter' })).toHaveTextContent(
        '2 accounts',
      )
    })

    it('filters by two categories and two payment methods, each repeating its URL key', async () => {
      const user = userEvent.setup({ delay: null })
      renderLedger()
      await screen.findByText(seedCreditCardPaymentTransfer.description)

      await toggleOptions(
        user,
        'Category filter',
        seedGroceriesCategory.name,
        seedSalaryCategory.name,
      )
      await toggleOptions(user, 'Payment method filter', 'Debit Card', 'Cash')

      expect(url()).toBe(
        '/ledger?month=2026-01&category=cat-1&category=cat-2&paymentMethod=pm-1&paymentMethod=pm-2',
      )
      await waitFor(() =>
        expect(screen.queryByText(seedCreditCardPaymentTransfer.description)).toBeNull(),
      )
      expect(await screen.findByText(seedGroceriesTransaction.description)).toBeInTheDocument()
      expect(screen.getByText('Monthly salary deposit')).toBeInTheDocument()
      expect(screen.getByRole('combobox', { name: 'Category filter' })).toHaveTextContent(
        '2 categories',
      )
      expect(screen.getByRole('combobox', { name: 'Payment method filter' })).toHaveTextContent(
        '2 payment methods',
      )
    })

    it('unchecking removes one id, and the "All" option removes the rest', async () => {
      const user = userEvent.setup({ delay: null })
      renderLedger('/ledger?month=2026-01&account=acct-1&account=acct-3')
      await screen.findByText(seedGroceriesTransaction.description)

      await toggleOptions(user, 'Account filter', 'Itau Checking')

      expect(url()).toBe('/ledger?month=2026-01&account=acct-3')
      expect(screen.getByRole('combobox', { name: 'Account filter' })).toHaveTextContent(
        'Nubank Credit Card',
      )

      await toggleOptions(user, 'Account filter', 'All accounts')

      expect(url()).toBe('/ledger?month=2026-01')
      expect(screen.getByRole('combobox', { name: 'Account filter' })).toHaveTextContent(
        'Account: All',
      )
    })

    it('still filters by an old single-value link', async () => {
      renderLedger('/ledger?month=2026-01&account=acct-3')

      expect(await screen.findByText(seedCreditCardPaymentTransfer.description)).toBeInTheDocument()
      expect(screen.queryByText(seedGroceriesTransaction.description)).not.toBeInTheDocument()
      expect(screen.getByRole('combobox', { name: 'Account filter' })).toHaveTextContent(
        'Nubank Credit Card',
      )
      expect(url()).toBe('/ledger?month=2026-01&account=acct-3')
    })

    it('choosing Transfer clears every chosen category and payment method', async () => {
      const user = userEvent.setup({ delay: null })
      renderLedger(
        '/ledger?month=2026-01&category=cat-1&category=cat-2&paymentMethod=pm-1&account=acct-1',
      )
      await screen.findByText(seedGroceriesTransaction.description)

      await chooseType(user, 'Transfers')

      expect(url()).toBe('/ledger?month=2026-01&type=transfer&account=acct-1')
    })
  })

  describe('search', () => {
    it('debounces typing into the URL (about 300 ms) and narrows the list', async () => {
      const user = userEvent.setup({ delay: null })
      renderLedger()
      await screen.findByText(seedGroceriesTransaction.description)

      await user.type(screen.getByRole('textbox', { name: 'Search' }), 'salary')
      // Nothing is written while typing; the URL follows once the typing pauses.
      expect(url()).toBe('/ledger?month=2026-01')
      await waitFor(() => expect(url()).toBe('/ledger?month=2026-01&q=salary'))

      await waitFor(() =>
        expect(screen.queryByText(seedGroceriesTransaction.description)).toBeNull(),
      )
      expect(screen.getByText('Monthly salary deposit')).toBeInTheDocument()
    })

    it('ignores case and accents', async () => {
      const user = userEvent.setup({ delay: null })
      renderLedger()
      await screen.findByText(seedCreditCardPaymentTransfer.description)

      await user.type(screen.getByRole('textbox', { name: 'Search' }), 'CRÉDIT')

      await waitFor(() =>
        expect(screen.queryByText(seedGroceriesTransaction.description)).toBeNull(),
      )
      expect(screen.getByText(seedCreditCardPaymentTransfer.description)).toBeInTheDocument()
    })

    it('replaces the history entry instead of pushing one per search', async () => {
      const user = userEvent.setup({ delay: null })
      renderLedger()
      await screen.findByText(seedGroceriesTransaction.description)
      const pushed = vi.spyOn(window.history, 'pushState')

      await user.type(screen.getByRole('textbox', { name: 'Search' }), 'sal')
      await waitFor(() => expect(url()).toContain('q=sal'))

      expect(pushed).not.toHaveBeenCalled()
      pushed.mockRestore()
    })

    it('limits the search box to 100 characters', async () => {
      renderLedger()

      expect(await screen.findByRole('textbox', { name: 'Search' })).toHaveAttribute(
        'maxlength',
        '100',
      )
    })

    it('clears with the clear button', async () => {
      const user = userEvent.setup({ delay: null })
      renderLedger('/ledger?month=2026-01&q=salary')
      await screen.findByText('Monthly salary deposit')

      await user.click(screen.getByRole('button', { name: 'Clear search' }))

      await waitFor(() => expect(url()).toBe('/ledger?month=2026-01'))
      expect(screen.getByRole('textbox', { name: 'Search' })).toHaveValue('')
      expect(await screen.findByText(seedGroceriesTransaction.description)).toBeInTheDocument()
    })

    it('offers "Search all time" when a search finds nothing in the period, and it finds the row', async () => {
      const user = userEvent.setup({ delay: null })
      renderLedger('/ledger?month=2026-01&q=bitcoin')

      expect(await screen.findByText('No matches in this period.')).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Search all time' }))

      expect(url()).toBe('/ledger?scope=range&q=bitcoin')
      expect(await screen.findAllByText(seedBitcoinBuyTransfer.description)).not.toHaveLength(0)
      expect(screen.queryByRole('button', { name: 'Search all time' })).not.toBeInTheDocument()
    })

    it('does not offer "Search all time" when already searching all time', async () => {
      renderLedger('/ledger?scope=range&q=zzzz')

      expect(await screen.findByText('No matches in this period.')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Search all time' })).not.toBeInTheDocument()
    })

    it('does not offer "Search all time" for an empty period without a search', async () => {
      renderLedger('/ledger?month=2020-01')

      expect(await screen.findByText('No transactions or transfers found.')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Search all time' })).not.toBeInTheDocument()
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

  describe('adding', () => {
    async function fillAndSubmitTransaction(user: ReturnType<typeof userEvent.setup>) {
      await user.type(await screen.findByRole('spinbutton', { name: 'Amount' }), '15')
      await selectOption(user, 'Category', seedGroceriesCategory.name)
      await selectOption(user, 'Account', seedCheckingAccount.name)
      await selectOption(user, 'Payment Method', seedDebitCardPaymentMethod.name)
      await user.type(screen.getByRole('combobox', { name: 'Description' }), 'Coffee run')
      await user.click(screen.getByRole('button', { name: 'Add' }))
    }

    it.each([VIEWPORT.mobile, VIEWPORT.desktop])(
      'has one New entry button, opening on Expense, at %i px',
      async (width) => {
        setViewportWidth(width)
        const user = userEvent.setup({ delay: null })
        renderLedger()
        await screen.findByText(seedGroceriesTransaction.description)
        expect(screen.queryByRole('button', { name: 'Add' })).not.toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'New entry' }))

        const dialog = await screen.findByRole('dialog')
        expect(within(dialog).getByRole('button', { name: 'Expense' })).toHaveAttribute(
          'aria-pressed',
          'true',
        )
        expect(screen.queryByRole('menu')).not.toBeInTheDocument()
      },
    )

    it('creates a transaction through the New transaction dialog', async () => {
      const user = userEvent.setup({ delay: null })
      renderLedger('/ledger?month=2026-01')
      await screen.findByText(seedGroceriesTransaction.description)

      await user.click(screen.getByRole('button', { name: 'New entry' }))
      expect(await screen.findByRole('heading', { name: 'New entry' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Expense' })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
      await fillAndSubmitTransaction(user)

      // The form date defaults to today (not January), so the row is not in this month's list:
      // the dialog closing without an error is the visible result here.
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })

    it('creates a transfer through the New transfer dialog', async () => {
      const user = userEvent.setup({ delay: null })
      renderLedger('/ledger?month=2026-01')
      await screen.findByText(seedGroceriesTransaction.description)

      await user.click(screen.getByRole('button', { name: 'New entry' }))
      const dialog = await screen.findByRole('dialog')
      await user.click(within(dialog).getByRole('button', { name: 'Transfer' }))
      expect(within(dialog).getByRole('heading', { name: 'New entry' })).toBeInTheDocument()
      expect(within(dialog).getByRole('button', { name: 'Transfer' })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
      const openAccounts = seedAccounts.filter((a) => !a.closed)
      await user.type(await screen.findByRole('spinbutton', { name: 'Amount' }), '15')
      await selectOption(user, 'From Account', openAccounts[0].name)
      await selectOption(user, 'To Account', openAccounts[1].name)
      await user.type(screen.getByRole('combobox', { name: 'Description' }), 'Move to savings')
      setPicker(/^Date/, '2026-01-15')
      await user.click(screen.getByRole('button', { name: 'Add' }))

      expect(await screen.findByText('Move to savings')).toBeInTheDocument()
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    })

    it('shows a save error inside the open transaction dialog', async () => {
      server.use(transactionClosedAccountConflictHandler)
      const user = userEvent.setup({ delay: null })
      renderLedger()
      await screen.findByText(seedGroceriesTransaction.description)

      await user.click(screen.getByRole('button', { name: 'New entry' }))
      await fillAndSubmitTransaction(user)

      const dialog = screen.getByRole('dialog')
      expect(
        await within(dialog).findByText(
          resolveErrorMessage('urn:my-finances:error:account-closed'),
        ),
      ).toBeInTheDocument()
    })

    it('opens the new-transaction dialog with the category from the Fuel page preset', async () => {
      server.use(
        http.get('/api/categories', () => HttpResponse.json([...seedCategories, seedFuelCategory])),
      )
      renderLedger({ pathname: '/ledger', state: { presetCategoryId: seedFuelCategory.id } })

      const dialog = await screen.findByRole('dialog')
      expect(within(dialog).getByRole('button', { name: 'Expense' })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
      expect(await within(dialog).findByRole('combobox', { name: 'Vehicle' })).toBeInTheDocument()
      expect(within(dialog).getByRole('combobox', { name: 'Category' })).toHaveTextContent(
        seedFuelCategory.name,
      )
    })

    it('reveals the fuel fields only for the fuel category (fuel details stay in the dialog)', async () => {
      server.use(
        http.get('/api/categories', () => HttpResponse.json([...seedCategories, seedFuelCategory])),
      )
      const user = userEvent.setup({ delay: null })
      renderLedger()
      await screen.findByText(seedGroceriesTransaction.description)

      await user.click(screen.getByRole('button', { name: 'New entry' }))
      expect(screen.queryByRole('combobox', { name: 'Vehicle' })).not.toBeInTheDocument()
      await selectOption(user, 'Category', seedFuelCategory.name)

      expect(await screen.findByRole('combobox', { name: 'Vehicle' })).toBeInTheDocument()
    })
  })

  describe('editing', () => {
    it('fetches a transaction by id and opens its dialog prefilled, then saves', async () => {
      const user = userEvent.setup({ delay: null })
      renderLedger()
      await rowAction(user, seedGroceriesTransaction.description, 'Edit')

      const dialog = await screen.findByRole('dialog')
      expect(within(dialog).getByText('Edit transaction')).toBeInTheDocument()
      const description = within(dialog).getByRole('combobox', { name: 'Description' })
      expect(description).toHaveValue(seedGroceriesTransaction.description)
      await user.clear(description)
      await user.type(description, 'Updated note')
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))

      expect(await screen.findByText('Updated note')).toBeInTheDocument()
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    })

    it('fetches a transfer by id and opens the transfer dialog prefilled, then saves', async () => {
      const user = userEvent.setup({ delay: null })
      renderLedger()
      await rowAction(user, seedCreditCardPaymentTransfer.description, 'Edit')

      const dialog = await screen.findByRole('dialog')
      expect(within(dialog).getByText('Edit transfer')).toBeInTheDocument()
      const description = within(dialog).getByRole('combobox', { name: 'Description' })
      expect(description).toHaveValue(seedCreditCardPaymentTransfer.description)
      await user.clear(description)
      await user.type(description, 'Updated transfer')
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))

      expect(await screen.findByText('Updated transfer')).toBeInTheDocument()
    })

    it('Cancel closes the dialog without saving', async () => {
      const user = userEvent.setup({ delay: null })
      renderLedger()
      await rowAction(user, seedGroceriesTransaction.description, 'Edit')

      const dialog = await screen.findByRole('dialog')
      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(screen.getByText(seedGroceriesTransaction.description)).toBeInTheDocument()
    })

    it('reports an entry that vanished before its edit dialog could load', async () => {
      server.use(http.get('/api/transactions/:id', () => new HttpResponse(null, { status: 404 })))
      const user = userEvent.setup({ delay: null })
      renderLedger()
      await rowAction(user, seedGroceriesTransaction.description, 'Edit')

      expect(await screen.findByText(/could not be found/i)).toBeInTheDocument()
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })

  describe('deleting', () => {
    it('deletes a transaction after confirming', async () => {
      const user = userEvent.setup({ delay: null })
      renderLedger()
      await rowAction(user, seedGroceriesTransaction.description, 'Delete')
      await screen.findByText('Delete this transaction?')
      await user.click(screen.getByRole('button', { name: 'Delete transaction' }))

      await waitFor(() =>
        expect(screen.queryByText(seedGroceriesTransaction.description)).not.toBeInTheDocument(),
      )
      // The transfer next to it is untouched.
      expect(screen.getByText(seedCreditCardPaymentTransfer.description)).toBeInTheDocument()
    })

    it('deletes a transfer after confirming, through the transfer endpoint', async () => {
      const user = userEvent.setup({ delay: null })
      renderLedger()
      await rowAction(user, seedCreditCardPaymentTransfer.description, 'Delete')
      await screen.findByText('Delete this transfer?')
      await user.click(screen.getByRole('button', { name: 'Delete transfer' }))

      await waitFor(() =>
        expect(
          screen.queryByText(seedCreditCardPaymentTransfer.description),
        ).not.toBeInTheDocument(),
      )
      expect(screen.getByText(seedGroceriesTransaction.description)).toBeInTheDocument()
    })
  })

  describe('?focus=', () => {
    it('opens the transfer named by focus for editing and removes only the focus key', async () => {
      server.use(accountsWithInvestmentHandler)
      renderLedger(`/ledger?type=transfer&focus=${seedBitcoinBuyTransfer.id}`)

      const dialog = await screen.findByRole('dialog')
      expect(within(dialog).getByText('Edit transfer')).toBeInTheDocument()
      expect(
        within(dialog).getByDisplayValue(seedBitcoinBuyTransfer.description),
      ).toBeInTheDocument()
      // Independent of the current period (the trade is in August, the view in this month).
      await waitFor(() => expect(url()).not.toContain('focus='))
      expect(url()).toContain('type=transfer')
    })

    it('shows an error for an unknown transfer id and clears focus', async () => {
      renderLedger('/ledger?focus=trf-missing')

      expect(await screen.findByText(/could not be found/i)).toBeInTheDocument()
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      await waitFor(() => expect(url()).not.toContain('focus='))
    })
  })

  describe('URL-driven dialogs (navigation state and ?focus=)', () => {
    /** The page plus buttons that drive history, and a probe for the location state. */
    function StatefulProbe() {
      const { state } = useLocation()
      return <div data-testid="state">{JSON.stringify(state)}</div>
    }

    function NavButtons({ focusId }: { focusId: string }) {
      const navigate = useNavigate()
      return (
        <>
          <button onClick={() => navigate('/elsewhere')}>go elsewhere</button>
          <button onClick={() => navigate(-1)}>go back</button>
          <button onClick={() => navigate(`/ledger?month=2026-01&focus=${focusId}`)}>
            open link
          </button>
        </>
      )
    }

    function renderWithHistory(entries: InitialEntry[]) {
      return renderWithRouter(
        <>
          <Routes>
            <Route path="/ledger" element={<LedgerPage />} />
            <Route path="/elsewhere" element={<p>elsewhere page</p>} />
          </Routes>
          <LocationProbe />
          <StatefulProbe />
          <NavButtons focusId={seedBitcoinBuyTransfer.id} />
        </>,
        { initialEntries: entries },
      )
    }

    it('consumes the preset category once: state is cleared in place and back does not reopen it', async () => {
      server.use(
        http.get('/api/categories', () => HttpResponse.json([...seedCategories, seedFuelCategory])),
      )
      renderWithHistory([
        '/elsewhere',
        {
          pathname: '/ledger',
          search: '?month=2026-01',
          state: { presetCategoryId: seedFuelCategory.id },
        },
      ])

      expect(await screen.findByRole('dialog')).toBeInTheDocument()
      // Cleared (replace, same path and search), keeping the rest of the URL.
      await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('null'))
      expect(url()).toBe('/ledger?month=2026-01')

      // The cleared state replaced the original entry, so back leaves the page entirely.
      await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      await userEvent.click(screen.getByRole('button', { name: 'go back' }))
      expect(await screen.findByText('elsewhere page')).toBeInTheDocument()
    })

    it('does not reopen the preset dialog after leaving the page and returning by history', async () => {
      server.use(
        http.get('/api/categories', () => HttpResponse.json([...seedCategories, seedFuelCategory])),
      )
      renderWithHistory([
        {
          pathname: '/ledger',
          search: '?month=2026-01',
          state: { presetCategoryId: seedFuelCategory.id },
        },
      ])
      await screen.findByRole('dialog')
      await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('null'))
      await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

      await userEvent.click(screen.getByRole('button', { name: 'go elsewhere' }))
      expect(await screen.findByText('elsewhere page')).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'go back' }))

      expect(await screen.findByText(seedGroceriesTransaction.description)).toBeInTheDocument()
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('opens no dialog and leaves the state alone when there is no preset', async () => {
      renderWithHistory([{ pathname: '/ledger', search: '?month=2026-01', state: { other: 1 } }])

      expect(await screen.findByText(seedGroceriesTransaction.description)).toBeInTheDocument()
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(screen.getByTestId('state')).toHaveTextContent('{"other":1}')
    })

    it('drops only the focus key, in place: other params stay and back does not reopen the transfer', async () => {
      server.use(accountsWithInvestmentHandler)
      renderWithHistory([
        '/elsewhere',
        `/ledger?month=2026-01&type=transfer&q=bitcoin&focus=${seedBitcoinBuyTransfer.id}`,
      ])

      expect(await screen.findByRole('dialog')).toBeInTheDocument()
      await waitFor(() => expect(url()).not.toContain('focus='))
      expect(url()).toBe('/ledger?month=2026-01&type=transfer&q=bitcoin')

      // The focus-less URL replaced the focus entry, so back leaves the page entirely.
      await userEvent.click(
        within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }),
      )
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      await userEvent.click(screen.getByRole('button', { name: 'go back' }))
      expect(await screen.findByText('elsewhere page')).toBeInTheDocument()
    })

    it('opens the same focus link again after the dialog was closed', async () => {
      server.use(accountsWithInvestmentHandler)
      renderWithHistory([`/ledger?month=2026-01&focus=${seedBitcoinBuyTransfer.id}`])

      const first = await screen.findByRole('dialog')
      expect(within(first).getByText('Edit transfer')).toBeInTheDocument()
      await waitFor(() => expect(url()).not.toContain('focus='))
      await userEvent.click(within(first).getByRole('button', { name: 'Cancel' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

      await userEvent.click(screen.getByRole('button', { name: 'open link' }))

      const second = await screen.findByRole('dialog')
      expect(within(second).getByText('Edit transfer')).toBeInTheDocument()
      await waitFor(() => expect(url()).not.toContain('focus='))
    })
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
