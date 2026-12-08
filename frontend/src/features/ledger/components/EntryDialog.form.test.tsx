import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import { seedCheckingAccount } from '../../../mocks/handlers/accounts'
import { seedGroceriesCategory } from '../../../mocks/handlers/categories'
import { seedDebitCardPaymentMethod } from '../../../mocks/handlers/paymentMethods'
import { seedGroceriesTransaction } from '../../../mocks/handlers/transactions'
import { seedCreditCardPaymentTransfer } from '../../../mocks/handlers/transfers'
import { selectOption } from '../../../test/utils/testUtils'
import { restoreViewport, setViewportWidth, VIEWPORT } from '../../../test/utils/viewport'
import { pickerInput } from '../../../test/utils/pickers'
import { SAVINGS, renderDialog, fillExpense, toggle } from './EntryDialog.testSupport'

describe('EntryDialog', () => {
  beforeEach(() => setViewportWidth(VIEWPORT.desktop))
  afterEach(restoreViewport)

  describe('focus', () => {
    it('focuses Amount when it opens on a transaction', async () => {
      renderDialog()

      expect(await screen.findByRole('spinbutton', { name: 'Amount' })).toHaveFocus()
    })

    it('puts focus back in Amount after Add and new on a transaction', async () => {
      const { user } = renderDialog()
      await fillExpense(user)

      await user.click(screen.getByRole('button', { name: 'Add and new' }))

      await waitFor(() =>
        expect(screen.getByRole('combobox', { name: 'Description' })).toHaveValue(''),
      )
      expect(screen.getByRole('spinbutton', { name: 'Amount' })).toHaveFocus()
    })

    it('puts focus in Amount (the first cleared field) after Add and new on a transfer', async () => {
      const { user } = renderDialog({ initialType: 'TRANSFER' })
      await screen.findByRole('combobox', { name: 'From Account' })
      await selectOption(user, 'From Account', seedCheckingAccount.name)
      await selectOption(user, 'To Account', SAVINGS)
      await user.type(screen.getByRole('spinbutton', { name: 'Amount' }), '5')
      await user.type(screen.getByRole('combobox', { name: 'Description' }), 'Top up')

      await user.click(screen.getByRole('button', { name: 'Add and new' }))

      await waitFor(() =>
        expect(screen.getByRole('spinbutton', { name: 'Amount' })).toHaveValue(null),
      )
      expect(screen.getByRole('spinbutton', { name: 'Amount' })).toHaveFocus()
      // From and To stay.
      expect(screen.getByRole('combobox', { name: 'From Account' })).toHaveTextContent(
        seedCheckingAccount.name,
      )
      expect(screen.getByRole('combobox', { name: 'To Account' })).toHaveTextContent(SAVINGS)
    })
  })

  describe('the redesigned form (F045)', () => {
    const follows = (first: HTMLElement, second: HTMLElement) =>
      expect(first.compareDocumentPosition(second)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    const field = (name: string) => screen.getByRole('combobox', { name })

    it('orders an expense: Amount, Description, Date, Account, Payment method, Category', async () => {
      renderDialog()
      const amount = await screen.findByRole('spinbutton', { name: 'Amount' })
      const order = [
        amount,
        field('Description'),
        pickerInput(/^Date/),
        field('Account'),
        field('Payment Method'),
        field('Category'),
      ]

      order.slice(1).forEach((next, i) => follows(order[i], next))
    })

    it('starts a transfer with Amount too, and focuses it', async () => {
      renderDialog({ initialType: 'TRANSFER' })
      const amount = await screen.findByRole('spinbutton', { name: 'Amount' })
      const order = [
        amount,
        field('Description'),
        pickerInput(/^Date/),
        field('From Account'),
        field('To Account'),
      ]

      order.slice(1).forEach((next, i) => follows(order[i], next))
      expect(amount).toHaveFocus()
    })

    it('switches forms with the segmented type control', async () => {
      const { user } = renderDialog()
      await screen.findByRole('spinbutton', { name: 'Amount' })

      await user.click(toggle('Transfer'))
      expect(await screen.findByRole('combobox', { name: 'From Account' })).toBeInTheDocument()
      expect(screen.queryByRole('combobox', { name: 'Category' })).not.toBeInTheDocument()

      await user.click(toggle('Income'))
      expect(field('Category')).toBeInTheDocument()
      expect(screen.queryByRole('combobox', { name: 'From Account' })).not.toBeInTheDocument()
    })

    it('has a close button in the title', async () => {
      const { user, onClose } = renderDialog()

      await user.click(await screen.findByRole('button', { name: 'Close' }))

      expect(onClose).toHaveBeenCalledTimes(1)
    })

    it('says on a suggestion what picking it fills', async () => {
      const { user } = renderDialog()
      await screen.findByRole('spinbutton', { name: 'Amount' })

      await user.type(field('Description'), 'w')
      const option = await screen.findByRole('option', { name: /Weekly groceries/ })

      expect(option).toHaveTextContent(
        `Fills ${seedGroceriesCategory.name} · ${seedCheckingAccount.name} · ${seedDebitCardPaymentMethod.name}`,
      )
      await user.click(option)
      expect(field('Category')).toHaveTextContent(seedGroceriesCategory.name)
      expect(field('Account')).toHaveTextContent(seedCheckingAccount.name)
      expect(field('Payment Method')).toHaveTextContent(seedDebitCardPaymentMethod.name)
    })

    it('leaves a field the user chose out of the caption', async () => {
      const { user } = renderDialog()
      await selectOption(user, 'Account', seedCheckingAccount.name)

      await user.type(field('Description'), 'w')

      expect(await screen.findByRole('option', { name: /Weekly groceries/ })).toHaveTextContent(
        `Fills ${seedGroceriesCategory.name} · ${seedDebitCardPaymentMethod.name}`,
      )
    })

    it('captions nothing while editing, since a pick changes only the description', async () => {
      const { user } = renderDialog({
        initialType: undefined,
        editingTransaction: { ...seedGroceriesTransaction, description: 'Weekly' },
      })
      await waitFor(() => expect(field('Category')).toHaveTextContent(seedGroceriesCategory.name))

      await user.type(field('Description'), ' g')

      expect(await screen.findByRole('option', { name: /Weekly groceries/ })).not.toHaveTextContent(
        'Fills',
      )
    })

    const notes = () => screen.queryByRole('textbox', { name: /additional notes/i })

    it.each(['EXPENSE', 'TRANSFER'] as const)(
      'keeps the notes of a new %s behind "+ Add notes"',
      async (initialType) => {
        const { user } = renderDialog({ initialType })
        await screen.findByRole('spinbutton', { name: 'Amount' })
        expect(notes()).not.toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Add notes' }))

        expect(notes()).toHaveFocus()
        expect(screen.queryByRole('button', { name: 'Add notes' })).not.toBeInTheDocument()
      },
    )

    it('hides the notes again for the entry after "Add and new"', async () => {
      const { user } = renderDialog()
      await fillExpense(user)
      await user.click(screen.getByRole('button', { name: 'Add notes' }))
      await user.type(notes()!, 'receipt')

      await user.click(screen.getByRole('button', { name: 'Add and new' }))

      await waitFor(() => expect(notes()).not.toBeInTheDocument())
      expect(screen.getByRole('spinbutton', { name: 'Amount' })).toHaveFocus()
    })

    it('shows the notes when editing an entry that has them', async () => {
      renderDialog({
        initialType: undefined,
        editingTransaction: { ...seedGroceriesTransaction, additionalNotes: 'receipt' },
      })

      expect(await screen.findByRole('textbox', { name: /additional notes/i })).toHaveValue(
        'receipt',
      )
    })

    it('shows the notes when editing a transfer that has them', async () => {
      renderDialog({
        initialType: undefined,
        editingTransfer: { ...seedCreditCardPaymentTransfer, additionalNotes: 'statement' },
      })

      expect(await screen.findByRole('textbox', { name: /additional notes/i })).toHaveValue(
        'statement',
      )
    })

    it('offers "+ Add notes" when editing an entry without them', async () => {
      renderDialog({
        initialType: undefined,
        editingTransaction: { ...seedGroceriesTransaction, additionalNotes: null },
      })

      expect(await screen.findByRole('button', { name: 'Add notes' })).toBeInTheDocument()
      expect(notes()).not.toBeInTheDocument()
    })
  })
})
