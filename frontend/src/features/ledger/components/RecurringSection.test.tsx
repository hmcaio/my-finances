import { describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { LedgerRecurring } from '../../../api/ledger/ledger'
import { seedLedgerRecurring } from '../../../mocks/handlers/ledger'
import { renderWithQueryClient } from '../../../test/utils/renderWithQueryClient'
import type { LedgerLookups } from '../hooks/useLedgerLookups'
import { RecurringSection } from './RecurringSection'

const lookups: LedgerLookups = {
  categoryName: (id) => (id === 'cat-2' ? 'Salary' : 'Groceries'),
  categoryType: (id) => (id === 'cat-2' ? 'INCOME' : 'EXPENSE'),
  accountName: () => 'Checking',
  paymentMethodName: () => 'Debit Card',
  productName: () => '',
}

const empty: LedgerRecurring = {
  confirmed: [],
  pending: [],
  upcoming: [],
  totals: { confirmed: 0, toGo: 0 },
}

function renderSection(recurring: LedgerRecurring | null = seedLedgerRecurring) {
  const onEdit = vi.fn()
  const onDelete = vi.fn()
  renderWithQueryClient(
    <RecurringSection
      recurring={recurring}
      lookups={lookups}
      onEdit={onEdit}
      onDelete={onDelete}
    />,
  )
  return { onEdit, onDelete, user: userEvent.setup() }
}

const section = () => screen.getByRole('region', { name: 'Recurring' })

const row = (description: string) =>
  within(within(section()).getByText(description).closest('li') as HTMLElement)

describe('RecurringSection', () => {
  it('lists the three kinds by date, each with its status, account and signed amount', () => {
    renderSection()

    const rows = within(section()).getAllByRole('listitem')
    expect(rows).toHaveLength(4)
    for (const [i, description] of ['Internet', 'Rent', 'Gym', 'Salary'].entries()) {
      expect(rows[i]).toHaveTextContent(description)
    }
    expect(row('Rent').getByText('Confirmed')).toBeInTheDocument()
    expect(row('Internet').getByText('Pending')).toBeInTheDocument()
    expect(row('Gym').getByText('Upcoming')).toBeInTheDocument()
    expect(row('Internet').getByText('Feb 3 · Groceries · Checking')).toBeInTheDocument()
    expect(row('Internet').getByText('− 100.00')).toBeInTheDocument()
    expect(row('Salary').getByText('+ 3,000.00')).toBeInTheDocument()
    expect(row('Salary').getByRole('img', { name: 'Income' })).toBeInTheDocument()
  })

  it('counts the confirmed rows and shows the amounts the response gives', () => {
    renderSection()

    expect(within(section()).getByText('1 of 4 confirmed: − 1,525.00')).toBeInTheDocument()
    expect(within(section()).getByText('To go: + 2,845.00')).toBeInTheDocument()
  })

  it('edits and deletes a confirmed row through its menu', async () => {
    const { onEdit, onDelete, user } = renderSection()

    await user.click(row('Rent').getByRole('button', { name: 'Actions for Rent' }))
    await user.click(screen.getByRole('menuitem', { name: 'Edit' }))
    await user.click(row('Rent').getByRole('button', { name: 'Actions for Rent' }))
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }))

    expect(onEdit).toHaveBeenCalledExactlyOnceWith(seedLedgerRecurring.confirmed[0])
    expect(onDelete).toHaveBeenCalledExactlyOnceWith(seedLedgerRecurring.confirmed[0])
  })

  it('opens the confirm form of a pending row, filled from it', async () => {
    const { user } = renderSection()

    await user.click(row('Internet').getByRole('button', { name: 'Confirm occurrence' }))

    const dialog = within(screen.getByRole('dialog'))
    expect(dialog.getByRole('spinbutton', { name: 'Amount' })).toHaveValue(100)
  })

  it('asks before dismissing a pending row', async () => {
    const { user } = renderSection()

    await user.click(row('Internet').getByRole('button', { name: 'Dismiss occurrence' }))

    expect(screen.getByRole('dialog', { name: 'Dismiss this occurrence?' })).toBeInTheDocument()
  })

  it('gives an upcoming row no action', () => {
    renderSection()

    expect(row('Gym').queryByRole('button')).not.toBeInTheDocument()
  })

  it('collapses its rows and keeps its header', async () => {
    const { user } = renderSection()
    const toggle = within(section()).getByRole('button', { name: 'Recurring' })
    expect(toggle).toHaveAttribute('aria-expanded', 'true')

    await user.click(toggle)

    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await waitFor(() => expect(within(section()).queryAllByRole('listitem')).toHaveLength(0))
    expect(within(section()).getByText('To go: + 2,845.00')).toBeInTheDocument()
  })

  it.each([
    ['there is no section', null],
    ['the section has no row', empty],
  ])('renders nothing when %s', (_, recurring) => {
    renderSection(recurring)

    expect(screen.queryByRole('region', { name: 'Recurring' })).not.toBeInTheDocument()
  })
})
