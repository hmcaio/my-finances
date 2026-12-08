import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { seedAccounts } from '../../mocks/handlers/accounts'
import { seedGroceriesCategory, seedSalaryCategory } from '../../mocks/handlers/categories'
import { seedGroceriesTransaction, transactions } from '../../mocks/handlers/transactions'
import { seedCreditCardPaymentTransfer } from '../../mocks/handlers/transfers'
import { toggleOptions } from '../../test/utils/testUtils'
import { restoreViewport, setViewportWidth, VIEWPORT } from '../../test/utils/viewport'
import { renderLedger, url, summaryCard } from './LedgerPage.testSupport'

async function chooseType(user: ReturnType<typeof userEvent.setup>, name: string) {
  const chips = screen.getByRole('group', { name: 'Type filter' })
  await user.click(within(chips).getByRole('button', { name }))
}

describe('LedgerPage', () => {
  // jsdom has no viewport, which MUI treats as the tablet band: pin the desktop layout.
  beforeEach(() => setViewportWidth(VIEWPORT.desktop))
  afterEach(restoreViewport)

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
})
