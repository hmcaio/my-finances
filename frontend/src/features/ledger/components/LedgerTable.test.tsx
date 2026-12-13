import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { LedgerDayTotal, LedgerEntry } from '../../../api/ledger/ledger'
import type { LoadState } from '../../../hooks/queryState'
import { renderWithQueryClient } from '../../../test/utils/renderWithQueryClient'
import { restoreViewport, setViewportWidth, VIEWPORT } from '../../../test/utils/viewport'
import { LedgerTable } from './LedgerTable'
import type { LedgerLookups } from '../hooks/useLedgerLookups'

const loaded: LoadState = { loading: false, loadError: null, reload: () => {} }

const NAMES: Record<string, string> = {
  checking: 'Checking',
  card: 'Credit Card',
  broker: 'Broker',
  groceries: 'Groceries',
  salary: 'Salary',
  debit: 'Debit Card',
  btc: 'Bitcoin',
  eth: 'Ether',
  sol: 'Solana',
  ada: 'Cardano',
  dot: 'Polkadot',
}
const lookups: LedgerLookups = {
  categoryName: (id) => NAMES[id] ?? id,
  categoryType: (id) => (id === 'salary' ? 'INCOME' : 'EXPENSE'),
  accountName: (id) => NAMES[id] ?? id,
  paymentMethodName: (id) => NAMES[id] ?? id,
  productName: (id) => NAMES[id] ?? id,
}

const base = {
  additionalNotes: null,
  categoryId: null,
  accountId: null,
  paymentMethodId: null,
  fromAccountId: null,
  toAccountId: null,
  tradeLines: [],
  liters: null,
  recurringTemplateId: null,
} satisfies Partial<LedgerEntry>

const expense: LedgerEntry = {
  ...base,
  id: 'tx-expense',
  type: 'EXPENSE',
  date: '2026-03-12',
  amount: 42.5,
  description: 'Weekly groceries',
  categoryId: 'groceries',
  accountId: 'checking',
  paymentMethodId: 'debit',
}
const income: LedgerEntry = {
  ...base,
  id: 'tx-income',
  type: 'INCOME',
  date: '2026-03-10',
  amount: 3000,
  description: 'Monthly salary',
  categoryId: 'salary',
  accountId: 'checking',
  paymentMethodId: 'debit',
}
const transfer: LedgerEntry = {
  ...base,
  id: 'trf-1',
  type: 'TRANSFER',
  date: '2026-03-05',
  amount: 200,
  description: 'Card payment',
  fromAccountId: 'checking',
  toAccountId: 'card',
}

function trade(productIds: string[]): LedgerEntry {
  return {
    ...transfer,
    id: 'trf-trade',
    description: 'Crypto settlement',
    fromAccountId: 'checking',
    toAccountId: 'broker',
    tradeLines: productIds.map((productId, i) => ({
      productId,
      side: i % 2 === 0 ? ('BUY' as const) : ('SELL' as const),
    })),
  }
}

const dayTotals: LedgerDayTotal[] = [
  // The net differs from the one expense row on purpose: the header shows the API's figure.
  { date: '2026-03-12', income: 0, expense: 99, net: -99 },
  { date: '2026-03-10', income: 3000, expense: 0, net: 3000 },
]

function renderTable(
  entries: LedgerEntry[],
  props: Partial<Parameters<typeof LedgerTable>[0]> = {},
) {
  return renderWithQueryClient(
    <LedgerTable
      entries={entries}
      dayTotals={dayTotals}
      state={loaded}
      lookups={lookups}
      {...props}
    />,
  )
}

const headings = () => screen.getAllByRole('heading').map((heading) => heading.textContent)
const day = (name: RegExp) => within(screen.getByRole('region', { name }))
const row = (description: string) =>
  within(screen.getByText(description).closest('li') as HTMLElement)

describe('LedgerTable', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 2, 12, 12, 0))
  })
  afterEach(() => {
    vi.useRealTimers()
    restoreViewport()
  })

  describe('day groups', () => {
    it('groups the rows under day headers in the order given, naming today', () => {
      renderTable([expense, income, transfer])

      expect(headings()).toEqual(['Today · Thu, Mar 12', 'Tue, Mar 10', 'Thu, Mar 5'])
      expect(day(/Mar 12/).getByText('Weekly groceries')).toBeInTheDocument()
      expect(day(/Mar 10/).getByText('Monthly salary')).toBeInTheDocument()
      expect(day(/Mar 10/).queryByText('Weekly groceries')).not.toBeInTheDocument()
    })

    it('names the year of a day outside the current one', () => {
      renderTable([{ ...expense, date: '2025-12-31' }], { dayTotals: [] })

      expect(headings()).toEqual(['Wed, Dec 31, 2025'])
    })

    it("shows each day's net from dayTotals", () => {
      renderTable([expense, income])

      expect(day(/Mar 12/).getByText('− 99.00')).toBeInTheDocument()
      expect(day(/Mar 10/).getByText('+ 3,000.00', { selector: '[data-day-net]' })).toBeVisible()
    })

    it('shows no total for a day with only transfers', () => {
      renderTable([transfer])

      const region = screen.getByRole('region', { name: /Mar 5/ })
      expect(region.querySelector('[data-day-net]')).toBeNull()
    })

    it('puts the rows of a day in one card, with the header above it', () => {
      renderTable([expense, { ...income, date: '2026-03-12' }, transfer])

      const region = screen.getByRole('region', { name: /Mar 12/ })
      const lists = within(region).getAllByRole('list')
      expect(lists).toHaveLength(1)
      expect(within(lists[0]).getAllByRole('listitem')).toHaveLength(2)
      expect(lists[0]).not.toContainElement(within(region).getByRole('heading'))
      expect(screen.getAllByRole('list')).toHaveLength(2)
    })

    it('uses the heading level asked for', () => {
      renderTable([expense], { headingLevel: 'h3' })

      expect(screen.getByRole('heading', { level: 3 })).toBeInTheDocument()
    })

    it.each([VIEWPORT.mobile, VIEWPORT.tablet, VIEWPORT.desktop])(
      'shows the same rows and no table at %i px',
      (width) => {
        setViewportWidth(width)
        renderTable([expense, income, transfer])

        expect(screen.queryByRole('table')).not.toBeInTheDocument()
        expect(screen.getAllByRole('listitem')).toHaveLength(3)
        expect(row('Weekly groceries').getByText('Groceries · Checking')).toBeInTheDocument()
      },
    )
  })

  describe('rows', () => {
    it('shows category, account, payment method and a signed amount', () => {
      renderTable([income, expense])

      const r = row('Monthly salary')
      expect(r.getByRole('img', { name: 'Income' })).toHaveTextContent('SA')
      expect(r.getByText('Salary · Checking')).toBeInTheDocument()
      expect(r.getByText('Debit Card')).toBeInTheDocument()
      expect(r.getByText('+ 3,000.00')).toBeInTheDocument()
      expect(row('Weekly groceries').getByRole('img', { name: 'Expense' })).toHaveTextContent('GR')
      expect(row('Weekly groceries').getByText('− 42.50')).toBeInTheDocument()
    })

    it('adds the litres of a fuel purchase', () => {
      renderTable([{ ...expense, liters: 32.4 }])

      expect(row('Weekly groceries').getByText('Groceries · Checking · 32.4 L')).toBeInTheDocument()
    })

    it('shows a transfer as from → to with an unsigned amount', () => {
      renderTable([transfer])

      const r = row('Card payment')
      expect(r.getByRole('img', { name: 'Transfer' })).toBeInTheDocument()
      expect(r.getByText('Checking → Credit Card')).toBeInTheDocument()
      expect(r.getByText('200.00')).toBeInTheDocument()
      expect(r.getByText('Transfer')).toBeInTheDocument()
    })

    it('shows a Buy/Sell chip per trade line', () => {
      renderTable([trade(['btc', 'eth'])])

      const r = row('Crypto settlement')
      expect(r.getByText('Buy Bitcoin')).toBeInTheDocument()
      expect(r.getByText('Sell Ether')).toBeInTheDocument()
    })

    it('collapses more than three chips into "+N more"', () => {
      renderTable([trade(['btc', 'eth', 'sol', 'ada', 'dot'])])

      const r = row('Crypto settlement')
      expect(r.getByText('Buy Solana')).toBeInTheDocument()
      expect(r.queryByText('Sell Cardano')).not.toBeInTheDocument()
      expect(r.getByText('+2 more')).toBeInTheDocument()
    })

    it('has no row menu without handlers (read-only)', () => {
      renderTable([expense])

      expect(screen.queryByRole('button')).not.toBeInTheDocument()
    })

    it("calls onEdit and onDelete with the entry of the row's menu", async () => {
      const user = userEvent.setup({ delay: null })
      const onEdit = vi.fn()
      const onDelete = vi.fn()
      renderTable([expense, transfer], { onEdit, onDelete })

      await user.click(
        row('Card payment').getByRole('button', { name: 'Actions for Card payment' }),
      )
      await user.click(screen.getByRole('menuitem', { name: 'Edit' }))
      await user.click(
        row('Weekly groceries').getByRole('button', { name: 'Actions for Weekly groceries' }),
      )
      await user.click(screen.getByRole('menuitem', { name: 'Delete' }))

      expect(onEdit).toHaveBeenCalledWith(transfer)
      expect(onDelete).toHaveBeenCalledWith(expense)
    })
  })

  describe('load states', () => {
    it('shows the empty message when there are no entries', () => {
      renderTable([], { emptyMessage: 'Nothing here.' })

      expect(screen.getByText('Nothing here.')).toBeInTheDocument()
    })

    it('shows a delayed placeholder during the first load', async () => {
      renderTable([], { state: { loading: true, loadError: null, reload: () => {} } })

      expect(screen.queryByText('Loading…')).not.toBeInTheDocument()
      expect(await screen.findByText('Loading…')).toBeInTheDocument()
    })

    it('shows a failure with Retry when the first load failed', async () => {
      const user = userEvent.setup({ delay: null })
      const onRetry = vi.fn()
      renderTable([], { state: { loading: false, loadError: 'boom', reload: () => {} }, onRetry })

      await user.click(await screen.findByRole('button', { name: 'Retry' }))

      expect(onRetry).toHaveBeenCalled()
    })
  })
})
