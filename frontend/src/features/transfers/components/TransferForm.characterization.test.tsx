import { describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { server } from '../../../mocks/server'
import { seedAccounts, seedInvestmentAccount } from '../../../mocks/handlers/accounts'
import { seedBitcoinBuyTransfer, seedBitcoinSellTransfer } from '../../../mocks/handlers/transfers'
import { selectOption } from '../../../test/utils/testUtils'
import {
  accounts,
  CHECKING,
  BROKER,
  renderForm,
  captureCreate,
  openTradeMode,
  pickBuyLine,
} from './TransferForm.testSupport'

describe('TransferForm characterization', () => {
  const NUBANK = seedAccounts[2].name

  it('never offers the picked From account as To', async () => {
    const user = userEvent.setup({ delay: null })
    renderForm()
    await selectOption(user, 'From Account', CHECKING)

    await user.click(screen.getByRole('combobox', { name: 'To Account' }))
    expect(await screen.findByRole('option', { name: NUBANK })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: CHECKING })).not.toBeInTheDocument()
  })

  it('flags both lines of one product that set a resulting balance', async () => {
    // The rule itself is duplicateResultingBalanceProductIds'; this is where its message shows.
    const line = { ...seedBitcoinBuyTransfer.tradeConfirmation!.lines[0], resultingBalance: 100 }
    renderForm({
      editing: { ...seedBitcoinBuyTransfer, tradeConfirmation: { lines: [line, line] } },
    })

    expect(
      await screen.findAllByText(
        'Only one line per product can set a resulting balance - leave it blank here.',
      ),
    ).toHaveLength(2)
  })

  it('drops every line product when the investment account changes', async () => {
    const user = userEvent.setup({ delay: null })
    const otherBroker = { ...seedInvestmentAccount, id: 'acct-inv-2', name: 'Other Broker' }
    renderForm({ accounts: [...accounts, otherBroker] })
    await pickBuyLine(user)
    expect(screen.getByRole('combobox', { name: 'Product' })).toHaveTextContent('Bitcoin')

    await selectOption(user, 'Investment Account', 'Other Broker')
    expect(screen.getByRole('combobox', { name: 'Product' })).not.toHaveTextContent('Bitcoin')

    // Back to the first account the pick is gone, not restored.
    await selectOption(user, 'Investment Account', BROKER)
    expect(screen.getByRole('combobox', { name: 'Product' })).not.toHaveTextContent('Bitcoin')
  })

  it('keeps a closed holding selectable on the line that already holds it', async () => {
    const closedHoldingTrade = {
      ...seedBitcoinBuyTransfer,
      tradeConfirmation: {
        lines: [{ ...seedBitcoinBuyTransfer.tradeConfirmation!.lines[0], productId: 'iprod-old' }],
      },
    }
    const user = userEvent.setup({ delay: null })
    renderForm({ editing: closedHoldingTrade })

    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Product' })).toHaveTextContent('Old CDB'),
    )
    await user.click(screen.getByRole('combobox', { name: 'Product' }))
    expect(await screen.findByRole('option', { name: 'Old CDB' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Bitcoin' })).toBeInTheDocument()
  })

  it('asks for every line quantity and unit price before showing a preview', async () => {
    const user = userEvent.setup({ delay: null })
    renderForm()
    await openTradeMode(user)

    expect(
      screen.getByText('Enter every line’s quantity and unit price for a settlement preview.'),
    ).toBeInTheDocument()
  })

  it('clears "Close this holding" when the side goes back to Buy', async () => {
    const user = userEvent.setup({ delay: null })
    renderForm()
    await pickBuyLine(user)
    await user.click(screen.getByRole('button', { name: 'Sell' }))
    await user.click(screen.getByRole('checkbox', { name: 'Close this holding' }))
    expect(screen.getByRole('checkbox', { name: 'Close this holding' })).toBeChecked()

    await user.click(screen.getByRole('button', { name: 'Buy' }))
    await user.click(screen.getByRole('button', { name: 'Sell' }))

    expect(screen.getByRole('checkbox', { name: 'Close this holding' })).not.toBeChecked()
  })

  it('derives the cash and investment accounts of an edited sell (investment on the from side)', async () => {
    const user = userEvent.setup({ delay: null })
    let sent: Record<string, unknown> | null = null
    server.use(
      http.patch('/api/transfers/:id', async ({ request }) => {
        sent = (await request.json()) as Record<string, unknown>
        return HttpResponse.json(seedBitcoinSellTransfer)
      }),
    )
    const onSaved = renderForm({ editing: seedBitcoinSellTransfer })

    expect(screen.getByRole('combobox', { name: 'Cash Account' })).toHaveTextContent(CHECKING)
    expect(screen.getByRole('combobox', { name: 'Investment Account' })).toHaveTextContent(BROKER)
    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Product' })).toHaveTextContent('Bitcoin'),
    )
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(sent).toMatchObject({
      cashAccountId: seedBitcoinSellTransfer.toAccountId,
      investmentAccountId: seedBitcoinSellTransfer.fromAccountId,
    })
  })

  it('edits a plain transfer through the edit endpoint with the plain shape', async () => {
    const user = userEvent.setup({ delay: null })
    let sent: Record<string, unknown> | null = null
    const editing = {
      id: 'trf-1',
      date: '2026-01-10',
      fromAccountId: seedAccounts[0].id,
      toAccountId: seedAccounts[2].id,
      amount: 200,
      description: 'Credit card payment',
      additionalNotes: 'note',
      taxes: null,
      tradeConfirmation: null,
    }
    server.use(
      http.patch('/api/transfers/:id', async ({ request }) => {
        sent = (await request.json()) as Record<string, unknown>
        return HttpResponse.json(editing)
      }),
    )
    const onSaved = renderForm({ editing })

    await user.clear(screen.getByRole('spinbutton', { name: 'Amount' }))
    await user.type(screen.getByRole('spinbutton', { name: 'Amount' }), '250')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(sent).toEqual({
      date: '2026-01-10',
      fromAccountId: seedAccounts[0].id,
      toAccountId: seedAccounts[2].id,
      amount: 250,
      description: 'Credit card payment',
      additionalNotes: 'note',
    })
  })

  it('reports null through onError when a save attempt starts', async () => {
    const user = userEvent.setup({ delay: null })
    const onError = vi.fn()
    captureCreate()
    const onSaved = renderForm({ onError })
    await selectOption(user, 'From Account', CHECKING)
    await selectOption(user, 'To Account', NUBANK)
    await user.type(screen.getByRole('spinbutton', { name: 'Amount' }), '25')
    await user.type(screen.getByRole('combobox', { name: 'Description' }), 'Pay')
    await user.click(screen.getByRole('button', { name: 'Add' }))

    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(onError).toHaveBeenCalledTimes(1)
    expect(onError).toHaveBeenCalledWith(null)
  })

  it('shows Cancel only with onCancel and wires it', async () => {
    const user = userEvent.setup({ delay: null })
    const onCancel = vi.fn()
    renderForm()
    expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument()
    renderForm({ onCancel })

    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('renders the caller banner in dialog mode', () => {
    renderForm({ dialog: true, banner: <p>Banner from the caller</p>, onCancel: vi.fn() })

    expect(screen.getByText('Banner from the caller')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add' })).toBeDisabled()
  })
})
