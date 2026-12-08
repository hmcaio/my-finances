import { describe, expect, it } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { seedAccounts } from '../../../mocks/handlers/accounts'
import { seedBitcoinBuyTransfer } from '../../../mocks/handlers/transfers'
import { selectOption } from '../../../test/utils/testUtils'
import { CHECKING, BROKER, renderForm, captureCreate } from './TransferForm.testSupport'

describe('TransferForm plain/trade toggle', () => {
  it('starts in Plain transfer mode with no trade fields', () => {
    renderForm()

    expect(screen.getByRole('button', { name: 'Plain transfer' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.queryByRole('group', { name: 'Trade lines' })).not.toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'From Account' })).toBeInTheDocument()
  })

  it('switching to Trade confirmation shows the cash/investment accounts and one blank line', async () => {
    const user = userEvent.setup({ delay: null })
    renderForm()

    await user.click(screen.getByRole('button', { name: 'Trade confirmation' }))

    expect(screen.getByRole('combobox', { name: 'Cash Account' })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Investment Account' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Trade lines' })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Product' })).toBeInTheDocument()
  })

  it('the Cash Account select never offers an INVESTMENT account', async () => {
    const user = userEvent.setup({ delay: null })
    renderForm()
    await user.click(screen.getByRole('button', { name: 'Trade confirmation' }))

    await user.click(screen.getByRole('combobox', { name: 'Cash Account' }))

    expect(await screen.findByRole('option', { name: CHECKING })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: BROKER })).not.toBeInTheDocument()
  })

  it('the From/To Account selects never offer an INVESTMENT account in plain mode', async () => {
    const user = userEvent.setup({ delay: null })
    renderForm()

    await user.click(screen.getByRole('combobox', { name: 'From Account' }))
    expect(await screen.findByRole('option', { name: CHECKING })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: BROKER })).not.toBeInTheDocument()
    await user.click(screen.getByRole('option', { name: CHECKING }))

    await user.click(screen.getByRole('combobox', { name: 'To Account' }))
    expect(await screen.findByRole('option', { name: seedAccounts[2].name })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: BROKER })).not.toBeInTheDocument()
  })

  it('switching to Plain transfer while editing a trade confirmation drops the investment account', async () => {
    const user = userEvent.setup({ delay: null })
    renderForm({ editing: seedBitcoinBuyTransfer })

    await user.click(screen.getByRole('button', { name: 'Plain transfer' }))

    // seedBitcoinBuyTransfer's toAccountId is the INVESTMENT account (the trade's buy side) - it
    // must not survive into the plain shape's To Account, while the unaffected From Account (the
    // cash side, non-investment) keeps its value.
    expect(screen.getByRole('combobox', { name: 'From Account' })).toHaveTextContent(CHECKING)
    expect(screen.getByRole('combobox', { name: 'To Account' })).not.toHaveTextContent(BROKER)
  })
})

describe('TransferForm plain transfers', () => {
  it('leaves a plain transfer without any trade fields', async () => {
    const user = userEvent.setup({ delay: null })
    const capture = captureCreate()
    const onSaved = renderForm()
    await selectOption(user, 'From Account', CHECKING)
    await selectOption(user, 'To Account', seedAccounts[2].name)
    await user.type(screen.getByRole('spinbutton', { name: 'Amount' }), '25')
    await user.type(screen.getByRole('combobox', { name: 'Description' }), 'Card payment')

    expect(screen.queryByRole('group', { name: 'Trade lines' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Add' }))

    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    const sent = capture.body()!
    expect(Object.keys(sent).sort()).toEqual(
      ['amount', 'date', 'description', 'fromAccountId', 'toAccountId'].sort(),
    )
    expect(within(document.body).queryByText(/Trade lines/)).not.toBeInTheDocument()
  })

  it('editing a plain transfer prefills its fields and mode', () => {
    renderForm({
      editing: {
        id: 'trf-1',
        date: '2026-01-10',
        fromAccountId: seedAccounts[0].id,
        toAccountId: seedAccounts[2].id,
        amount: 200,
        description: 'Credit card payment',
        additionalNotes: null,
        taxes: null,
        tradeConfirmation: null,
      },
    })

    expect(screen.getByRole('button', { name: 'Plain transfer' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByRole('spinbutton', { name: 'Amount' })).toHaveValue(200)
  })
})
