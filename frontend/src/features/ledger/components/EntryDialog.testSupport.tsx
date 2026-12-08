import { vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { server } from '../../../mocks/server'
import { seedAccounts, seedCheckingAccount } from '../../../mocks/handlers/accounts'
import { seedGroceriesCategory } from '../../../mocks/handlers/categories'
import { seedDebitCardPaymentMethod } from '../../../mocks/handlers/paymentMethods'
import { renderWithQueryClient } from '../../../test/utils/renderWithQueryClient'
import { selectOption } from '../../../test/utils/testUtils'
import { EntryDialog } from './EntryDialog'

export type Props = Partial<Parameters<typeof EntryDialog>[0]>

export const SAVINGS = seedAccounts[2].name

export function renderDialog(props: Props = {}) {
  const onClose = vi.fn()
  renderWithQueryClient(<EntryDialog initialType="EXPENSE" onClose={onClose} {...props} />)
  return { user: userEvent.setup({ delay: null }), onClose }
}

/** Records the JSON body of every create, while the default handlers keep answering. */
export function recordCreates() {
  const sent: { kind: 'transaction' | 'transfer'; body: Record<string, unknown> }[] = []
  server.use(
    http.post('/api/transactions', async ({ request }) => {
      sent.push({ kind: 'transaction', body: (await request.clone().json()) as never })
    }),
    http.post('/api/transfers', async ({ request }) => {
      sent.push({ kind: 'transfer', body: (await request.clone().json()) as never })
    }),
  )
  return sent
}

export type User = ReturnType<typeof userEvent.setup>

export async function fillExpense(
  user: User,
  description = 'Coffee run',
  category = seedGroceriesCategory.name,
) {
  await user.type(await screen.findByRole('spinbutton', { name: 'Amount' }), '15')
  await selectOption(user, 'Category', category)
  await selectOption(user, 'Account', seedCheckingAccount.name)
  await selectOption(user, 'Payment Method', seedDebitCardPaymentMethod.name)
  await user.type(screen.getByRole('combobox', { name: 'Description' }), description)
}

export const toggle = (name: string) =>
  within(screen.getByRole('group', { name: 'Entry type' })).getByRole('button', { name })
