import { vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { server } from '../../../mocks/server'
import { seedAccounts, seedInvestmentAccount } from '../../../mocks/handlers/accounts'
import { seedBitcoinBuyTransfer } from '../../../mocks/handlers/transfers'
import { selectOption } from '../../../test/utils/testUtils'
import { TransferForm } from './TransferForm'
import { renderWithQueryClient } from '../../../test/utils/renderWithQueryClient'

export const accounts = [...seedAccounts, seedInvestmentAccount]

export const CHECKING = seedAccounts[0].name

export const BROKER = seedInvestmentAccount.name

export function renderForm(
  props: Partial<Parameters<typeof TransferForm>[0]> = {},
): ReturnType<typeof vi.fn> {
  const onSaved = vi.fn()
  renderWithQueryClient(
    <TransferForm accounts={accounts} onSaved={onSaved} onError={vi.fn()} {...props} />,
  )
  return onSaved
}

/** Captures the body of the next `POST /api/transfers`, answering like the default handler. */
export function captureCreate(): { body: () => Record<string, unknown> | null } {
  let sent: Record<string, unknown> | null = null
  server.use(
    http.post('/api/transfers', async ({ request }) => {
      sent = (await request.json()) as Record<string, unknown>
      return HttpResponse.json(seedBitcoinBuyTransfer, { status: 201 })
    }),
  )
  return { body: () => sent }
}

export async function openTradeMode(
  user: ReturnType<typeof userEvent.setup>,
  cash = CHECKING,
  investment = BROKER,
) {
  await user.click(screen.getByRole('button', { name: 'Trade confirmation' }))
  await selectOption(user, 'Cash Account', cash)
  await selectOption(user, 'Investment Account', investment)
}

export async function pickBuyLine(user: ReturnType<typeof userEvent.setup>, product = 'Bitcoin') {
  await openTradeMode(user)
  await selectOption(user, 'Product', product)
}
