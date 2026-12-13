import { describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CHECKING, pickBuyLine, renderForm } from './TransferForm.testSupport'

const lineCards = () => screen.getAllByRole('group', { name: /^Line \d$/ })

/** `first` comes before `second` in the document. */
function expectBefore(first: Element, second: Element) {
  expect(first.compareDocumentPosition(second)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
}

async function typeLine(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByRole('spinbutton', { name: 'Quantity' }), '10')
  await user.type(screen.getByRole('spinbutton', { name: 'Unit price' }), '100')
}

describe('TransferForm trade layout (F049)', () => {
  it('puts the header fields before the lines', async () => {
    const user = userEvent.setup({ delay: null })
    renderForm({ dialog: true })
    await pickBuyLine(user)

    const lines = screen.getByRole('group', { name: 'Trade lines' })
    for (const field of [
      screen.getByRole('combobox', { name: 'Cash Account' }),
      screen.getByRole('combobox', { name: 'Investment Account' }),
      screen.getByRole('group', { name: 'Date' }),
      screen.getByRole('spinbutton', { name: 'Taxes' }),
      screen.getByRole('combobox', { name: 'Description' }),
    ]) {
      expectBefore(field, lines)
    }
  })

  it('keeps the account pickers labelled once an account is picked', async () => {
    const user = userEvent.setup({ delay: null })
    renderForm({ dialog: true })
    await pickBuyLine(user)

    for (const name of ['Cash Account', 'Investment Account']) {
      expect(screen.getByText(name, { selector: '.MuiInputLabel-root' })).toBeInTheDocument()
    }
  })

  it('shows one card per line, with a Buy / Sell control, and "+ Add line" adds one', async () => {
    const user = userEvent.setup({ delay: null })
    renderForm({ dialog: true })
    await pickBuyLine(user)

    const [card] = lineCards()
    const side = within(within(card).getByRole('group', { name: 'Side' }))
    expect(side.getByRole('button', { name: 'Buy' })).toHaveAttribute('aria-pressed', 'true')
    expect(side.getByRole('button', { name: 'Sell' })).toHaveAttribute('aria-pressed', 'false')
    expect(within(card).getByRole('combobox', { name: 'Product' })).toBeInTheDocument()
    expect(within(card).getByRole('spinbutton', { name: 'Resulting balance' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Add line' }))

    expect(lineCards()).toHaveLength(2)
  })

  it('offers "Close this holding" inside the card of a SELL line only', async () => {
    const user = userEvent.setup({ delay: null })
    renderForm({ dialog: true })
    await pickBuyLine(user)
    const [card] = lineCards()
    expect(within(card).queryByRole('checkbox')).not.toBeInTheDocument()

    await user.click(within(card).getByRole('button', { name: 'Sell' }))

    expect(within(card).getByRole('checkbox', { name: 'Close this holding' })).toBeInTheDocument()
  })

  it('keeps a side picked: pressing it again changes nothing', async () => {
    const user = userEvent.setup({ delay: null })
    renderForm({ dialog: true })
    await pickBuyLine(user)
    const buy = screen.getByRole('button', { name: 'Buy' })

    await user.click(buy)

    expect(buy).toHaveAttribute('aria-pressed', 'true')
  })

  it.each([
    ['Buy', `You pay from ${CHECKING}`, '1,000.00'],
    ['Sell', `You receive in ${CHECKING}`, '1,000.00'],
  ])('reads the settlement of a %s above the action bar', async (side, text, amount) => {
    const user = userEvent.setup({ delay: null })
    renderForm({ dialog: true, onCancel: vi.fn() })
    await pickBuyLine(user)
    await user.click(screen.getByRole('button', { name: side }))
    await typeLine(user)

    const label = screen.getByText(text)
    expect(screen.getByText(amount)).toBeInTheDocument()
    // Outside the scrolling body, so it stays in view above Cancel and Add.
    expect(label.closest('.MuiDialogContent-root')).toBeNull()
    expectBefore(label, screen.getByRole('button', { name: 'Cancel' }))
  })
})
