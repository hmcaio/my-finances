import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { seedAccounts } from '../../../mocks/handlers/accounts'
import { CHECKING, renderForm } from './TransferForm.testSupport'

describe('TransferForm description suggestions (F042)', () => {
  const NUBANK_NAME = seedAccounts[2].name
  const field = () => screen.getByRole('combobox', { name: 'Description' })

  it('lists plain transfers with their accounts, and a pick fills From and To', async () => {
    const user = userEvent.setup({ delay: null })
    renderForm()

    await user.type(field(), 'card')
    const option = await screen.findByRole('option', { name: /Credit card payment/ })
    expect(option).toHaveTextContent(`Fills ${CHECKING} · ${NUBANK_NAME}`)
    await user.click(option)

    expect(field()).toHaveValue('Credit card payment')
    expect(screen.getByRole('combobox', { name: 'From Account' })).toHaveTextContent(CHECKING)
    expect(screen.getByRole('combobox', { name: 'To Account' })).toHaveTextContent(NUBANK_NAME)
    expect(screen.getByRole('spinbutton', { name: 'Amount' })).toHaveValue(null)
  })

  it('offers no list in trade mode', async () => {
    const user = userEvent.setup({ delay: null })
    renderForm()
    await user.click(screen.getByRole('button', { name: 'Trade confirmation' }))

    await user.type(field(), 'card')

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })
})
