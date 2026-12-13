import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { server } from '../../../mocks/server'
import { seedCheckingAccount } from '../../../mocks/handlers/accounts'
import { seedGroceriesTransaction, transactions } from '../../../mocks/handlers/transactions'
import { seedCreditCardPaymentTransfer } from '../../../mocks/handlers/transfers'
import { renderWithRouter } from '../../../test/utils/testUtils'
import { restoreViewport, setViewportWidth, VIEWPORT } from '../../../test/utils/viewport'
import { AccountLedger } from './AccountLedger'
import { currentMonth } from '../../../utils/localDate'
import { pickerInput, shownAs } from '../../../test/utils/pickers'

/** The page holds the month (F049). */
function Harness() {
  const [month, setMonth] = useState(currentMonth)
  return (
    <AccountLedger
      accountId={seedCheckingAccount.id}
      month={month}
      onMonthChange={setMonth}
      showSummary
    />
  )
}

describe('AccountLedger', () => {
  beforeEach(() => {
    setViewportWidth(VIEWPORT.desktop)
    // The seeded rows are all in January 2026, and the embed opens on the current month: pin the
    // clock there (only Date is faked, so MSW and RTL timers keep running).
    vi.stubEnv('TZ', 'America/Sao_Paulo')
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 0, 15, 12, 0))
  })
  afterEach(() => {
    restoreViewport()
    vi.useRealTimers()
    vi.unstubAllEnvs()
  })

  it('asks for this account and the current month, and lists its transactions and transfers', async () => {
    const requests: URL[] = []
    server.use(
      http.get('/api/ledger', ({ request }) => {
        requests.push(new URL(request.url))
        return undefined
      }),
    )
    renderWithRouter(<Harness />)

    expect(await screen.findByText(seedGroceriesTransaction.description)).toBeInTheDocument()
    expect(screen.getByText(seedCreditCardPaymentTransfer.description)).toBeInTheDocument()
    expect(requests[0].searchParams.get('accountId')).toBe(seedCheckingAccount.id)
    expect(requests[0].searchParams.get('dateFrom')).toBe('2026-01-01')
    expect(requests[0].searchParams.get('dateTo')).toBe('2026-01-31')
    expect(pickerInput('Month')).toHaveValue(shownAs('2026-01'))
  })

  it("groups the month's rows under day headers with the day's net", async () => {
    renderWithRouter(<Harness />)
    await screen.findByText(seedGroceriesTransaction.description)

    const days = screen.getAllByRole('region')
    expect(days.length).toBeGreaterThan(0)
    for (const region of days) {
      expect(within(region).getByRole('heading', { level: 3 })).toBeInTheDocument()
    }
    const grocery = screen.getByText(seedGroceriesTransaction.description).closest('section')
    expect(grocery?.querySelector('[data-day-net]')).toHaveTextContent('− 42.50')
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('shows the income, expense and net of the month', async () => {
    renderWithRouter(<Harness />)
    await screen.findByText(seedGroceriesTransaction.description)

    const summary = screen.getByRole('group', { name: 'Summary of this period' })
    expect(within(summary).getByText('+ 3,000.00')).toBeInTheDocument()
    expect(within(summary).getByText('− 42.50')).toBeInTheDocument()
    expect(within(summary).getByText('+ 2,957.50')).toBeInTheDocument()
  })

  it('re-requests when the month is stepped', async () => {
    const user = userEvent.setup({ delay: null })
    const requests: URL[] = []
    server.use(
      http.get('/api/ledger', ({ request }) => {
        requests.push(new URL(request.url))
        return undefined
      }),
    )
    renderWithRouter(<Harness />)
    await screen.findByText(seedGroceriesTransaction.description)

    await user.click(screen.getByRole('button', { name: 'Next month' }))

    expect(pickerInput('Month')).toHaveValue(shownAs('2026-02'))
    expect(
      await screen.findByText('No transactions or transfers in this month.'),
    ).toBeInTheDocument()
    const last = requests[requests.length - 1]
    expect(last.searchParams.get('dateFrom')).toBe('2026-02-01')
    expect(last.searchParams.get('dateTo')).toBe('2026-02-28')
    expect(screen.queryByText(seedGroceriesTransaction.description)).not.toBeInTheDocument()
  })

  it('is read-only: no edit, delete or add controls', async () => {
    renderWithRouter(<Harness />)
    await screen.findByText(seedGroceriesTransaction.description)

    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add' })).not.toBeInTheDocument()
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Search' })).not.toBeInTheDocument()
  })

  it('links to the full Ledger for this account and month', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithRouter(<Harness />)
    await screen.findByText(seedGroceriesTransaction.description)

    expect(screen.getByRole('link', { name: 'View in Ledger' })).toHaveAttribute(
      'href',
      `/ledger?account=${seedCheckingAccount.id}&month=2026-01`,
    )

    await user.click(screen.getByRole('button', { name: 'Previous month' }))

    expect(screen.getByRole('link', { name: 'View in Ledger' })).toHaveAttribute(
      'href',
      `/ledger?account=${seedCheckingAccount.id}&month=2025-12`,
    )
  })

  it('marks a recurring row with the icon and asks for no Recurring section', async () => {
    transactions.add({
      ...seedGroceriesTransaction,
      id: 'txn-rent',
      description: 'Rent',
      recurringTemplateVersionId: 'rtv-1',
    })
    const requests: URL[] = []
    server.use(
      http.get('/api/ledger', ({ request }) => {
        requests.push(new URL(request.url))
        return undefined
      }),
    )
    renderWithRouter(<Harness />)

    const rent = (await screen.findByText('Rent')).closest('li') as HTMLElement
    expect(within(rent).getByRole('img', { name: 'Recurring' })).toBeInTheDocument()
    expect(requests[0].searchParams.has('recurring')).toBe(false)
    expect(screen.queryByRole('region', { name: 'Recurring' })).not.toBeInTheDocument()
  })
})
