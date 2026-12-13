import { describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { server } from '../../../mocks/server'
import { seedAccounts, seedInvestmentAccount } from '../../../mocks/handlers/accounts'
import { seedBitcoinBuyTransfer } from '../../../mocks/handlers/transfers'
import { seedInvestmentHoldings } from '../../../mocks/handlers/investmentHoldings'
import { seedInvestmentProducts } from '../../../mocks/handlers/investmentProducts'
import { resolveErrorMessage } from '../../../test/utils/errorMessages'
import { formatMoney } from '../../../i18n/format'
import { type TransferFormPreset } from './TransferForm'
import {
  CHECKING,
  BROKER,
  renderForm,
  captureCreate,
  openTradeMode,
  pickBuyLine,
} from './TransferForm.testSupport'

describe('TransferForm trade confirmations', () => {
  it('shows a product select with only the open holdings of the picked investment account', async () => {
    const user = userEvent.setup({ delay: null })
    renderForm()
    await openTradeMode(user)

    await user.click(screen.getByRole('combobox', { name: 'Product' }))

    expect(await screen.findByRole('option', { name: 'Bitcoin' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Tesouro Selic 2029' })).toBeInTheDocument()
    // "Old CDB" is closed: a closed holding takes no new line.
    expect(screen.queryByRole('option', { name: 'Old CDB' })).not.toBeInTheDocument()
  })

  it('offers the holdings by product name', async () => {
    const names = ['Zeta Fund', 'beta Fund', 'Índice Fund']
    server.use(
      http.get('/api/investment-products', () =>
        HttpResponse.json({
          content: names.map((name) => ({ ...seedInvestmentProducts[0], id: name, name })),
          page: { size: 100, number: 0, totalElements: 3, totalPages: 1 },
        }),
      ),
      http.get('/api/investment-holdings', () =>
        HttpResponse.json(
          names.map((name) => ({ ...seedInvestmentHoldings[0], id: name, productId: name })),
        ),
      ),
    )
    const user = userEvent.setup({ delay: null })
    renderForm()
    await openTradeMode(user)

    await user.click(screen.getByRole('combobox', { name: 'Product' }))
    await screen.findByRole('option', { name: 'Zeta Fund' })

    expect(
      screen.getAllByRole('option', { name: /Fund$/ }).map((option) => option.textContent),
    ).toEqual(['beta Fund', 'Índice Fund', 'Zeta Fund'])
  })

  it('previews the net settlement of a single BUY line, paid from cash', async () => {
    const user = userEvent.setup({ delay: null })
    renderForm()
    await pickBuyLine(user)

    await user.type(screen.getByRole('spinbutton', { name: 'Quantity' }), '10')
    await user.type(screen.getByRole('spinbutton', { name: 'Unit price' }), '100')
    await user.clear(screen.getByRole('spinbutton', { name: 'Taxes' }))
    await user.type(screen.getByRole('spinbutton', { name: 'Taxes' }), '5')

    expect(screen.getByText(`You pay from ${CHECKING}`)).toBeInTheDocument()
    expect(screen.getByText(formatMoney(1005, 'en'))).toBeInTheDocument()
  })

  it('previews the net settlement of a single SELL line, received in cash', async () => {
    const user = userEvent.setup({ delay: null })
    renderForm()
    await pickBuyLine(user)
    await user.click(screen.getByRole('button', { name: 'Sell' }))

    await user.type(screen.getByRole('spinbutton', { name: 'Quantity' }), '10')
    await user.type(screen.getByRole('spinbutton', { name: 'Unit price' }), '100')
    await user.clear(screen.getByRole('spinbutton', { name: 'Taxes' }))
    await user.type(screen.getByRole('spinbutton', { name: 'Taxes' }), '5')

    expect(screen.getByText(`You receive in ${CHECKING}`)).toBeInTheDocument()
    expect(screen.getByText('995.00')).toBeInTheDocument()
  })

  it('offers "Close this holding" only on a SELL line', async () => {
    const user = userEvent.setup({ delay: null })
    renderForm()
    await pickBuyLine(user)

    expect(screen.queryByRole('checkbox', { name: 'Close this holding' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Sell' }))

    expect(screen.getByRole('checkbox', { name: 'Close this holding' })).toBeInTheDocument()
  })

  it('adds and removes lines', async () => {
    const user = userEvent.setup({ delay: null })
    renderForm()
    await openTradeMode(user)

    await user.click(screen.getByRole('button', { name: 'Add line' }))

    expect(screen.getAllByRole('combobox', { name: 'Product' })).toHaveLength(2)

    await user.click(screen.getAllByRole('button', { name: 'Remove line' })[0])

    expect(screen.getAllByRole('combobox', { name: 'Product' })).toHaveLength(1)
  })

  it('creates a single-line buy with the derived amount and direction', async () => {
    const user = userEvent.setup({ delay: null })
    const capture = captureCreate()
    const onSaved = renderForm()
    await pickBuyLine(user)
    await user.type(screen.getByRole('spinbutton', { name: 'Quantity' }), '10')
    await user.type(screen.getByRole('spinbutton', { name: 'Unit price' }), '100')
    await user.clear(screen.getByRole('spinbutton', { name: 'Taxes' }))
    await user.type(screen.getByRole('spinbutton', { name: 'Taxes' }), '5')
    await user.type(screen.getByRole('spinbutton', { name: 'Resulting balance' }), '2000')
    await user.type(screen.getByRole('combobox', { name: 'Description' }), 'Buy order')
    await user.click(screen.getByRole('button', { name: 'Add' }))

    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(capture.body()).toMatchObject({
      cashAccountId: seedAccounts[0].id,
      investmentAccountId: seedInvestmentAccount.id,
      tradeConfirmation: {
        taxes: 5,
        lines: [
          {
            productId: 'iprod-btc',
            side: 'BUY',
            quantity: 10,
            unitPrice: 100,
            resultingBalance: 2000,
            closeHolding: false,
          },
        ],
      },
    })
    expect(capture.body()).not.toHaveProperty('amount')
    expect(capture.body()).not.toHaveProperty('fromAccountId')
  })

  it('sends no resultingBalance when the field is left blank', async () => {
    const user = userEvent.setup({ delay: null })
    const capture = captureCreate()
    const onSaved = renderForm()
    await pickBuyLine(user)
    await user.type(screen.getByRole('spinbutton', { name: 'Quantity' }), '10')
    await user.type(screen.getByRole('spinbutton', { name: 'Unit price' }), '100')
    await user.type(screen.getByRole('combobox', { name: 'Description' }), 'Top up')
    await user.click(screen.getByRole('button', { name: 'Add' }))

    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    const lines = capture.body()!.tradeConfirmation as { lines: Record<string, unknown>[] }
    expect(lines.lines[0]).not.toHaveProperty('resultingBalance')
  })

  it('warns when the settlement nets to exactly zero', async () => {
    // The rule itself is isTransferFormValid's (transferValidation.test.ts); this is its message.
    const line = seedBitcoinBuyTransfer.tradeConfirmation!.lines[0]
    renderForm({
      editing: {
        ...seedBitcoinBuyTransfer,
        taxes: 0,
        tradeConfirmation: { lines: [line, { ...line, productId: 'iprod-selic', side: 'SELL' }] },
      },
    })

    expect(
      await screen.findByText(
        'This settlement nets to exactly zero and will be rejected - check the lines.',
      ),
    ).toBeInTheDocument()
  })

  it('surfaces the conflict message when the backend rejects the trade', async () => {
    const user = userEvent.setup({ delay: null })
    server.use(
      http.post('/api/transfers', () =>
        HttpResponse.json({ type: 'urn:my-finances:error:account-closed' }, { status: 409 }),
      ),
    )
    const onError = vi.fn()
    renderForm({ onError })
    await pickBuyLine(user)
    await user.type(screen.getByRole('spinbutton', { name: 'Quantity' }), '1')
    await user.type(screen.getByRole('spinbutton', { name: 'Unit price' }), '10')
    await user.type(screen.getByRole('combobox', { name: 'Description' }), 'x')
    await user.click(screen.getByRole('button', { name: 'Add' }))

    await waitFor(() =>
      expect(onError).toHaveBeenCalledWith(
        resolveErrorMessage('urn:my-finances:error:account-closed'),
      ),
    )
  })

  it('starts from a Buy preset: trade mode, investment account, product and description filled in', async () => {
    const preset: TransferFormPreset = {
      direction: 'buy',
      investmentAccountId: seedInvestmentAccount.id,
      productId: 'iprod-btc',
      productName: 'Bitcoin',
    }
    renderForm({ preset })

    expect(screen.getByRole('combobox', { name: 'Description' })).toHaveValue('Buy Bitcoin')
    expect(screen.getByRole('combobox', { name: 'Investment Account' })).toHaveTextContent(BROKER)
    // The product list arrives after the select first renders.
    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Product' })).toHaveTextContent('Bitcoin'),
    )
  })

  it('starts from a Sell preset with "Close this holding" available', async () => {
    renderForm({
      preset: {
        direction: 'sell',
        investmentAccountId: seedInvestmentAccount.id,
        productId: 'iprod-btc',
        productName: 'Bitcoin',
      },
    })

    expect(screen.getByRole('combobox', { name: 'Investment Account' })).toHaveTextContent(BROKER)
    expect(await screen.findByRole('checkbox', { name: 'Close this holding' })).toBeInTheDocument()
  })

  it('edits a trade confirmation, prefilling its line and sending the new shape', async () => {
    const user = userEvent.setup({ delay: null })
    let sent: Record<string, unknown> | null = null
    server.use(
      http.patch('/api/transfers/:id', async ({ request }) => {
        sent = (await request.json()) as Record<string, unknown>
        return HttpResponse.json(seedBitcoinBuyTransfer)
      }),
    )
    const onSaved = renderForm({ editing: seedBitcoinBuyTransfer })

    // The product list arrives after the select first renders.
    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Product' })).toHaveTextContent('Bitcoin'),
    )
    expect(screen.getByRole('spinbutton', { name: 'Quantity' })).toHaveValue(0.01)
    expect(screen.getByRole('spinbutton', { name: 'Unit price' })).toHaveValue(100000)

    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(sent).toMatchObject({
      cashAccountId: seedBitcoinBuyTransfer.fromAccountId,
      investmentAccountId: seedBitcoinBuyTransfer.toAccountId,
      tradeConfirmation: { taxes: 5, lines: [{ productId: 'iprod-btc', quantity: 0.01 }] },
    })
  })
})
