import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import { server } from '../../../mocks/server'
import { seedAccounts, seedCheckingAccount } from '../../../mocks/handlers/accounts'
import { seedGroceriesCategory, seedSalaryCategory } from '../../../mocks/handlers/categories'
import { seedDebitCardPaymentMethod } from '../../../mocks/handlers/paymentMethods'
import { transactionClosedAccountConflictHandler } from '../../../mocks/handlers/transactions'
import { resolveErrorMessage } from '../../../test/utils/errorMessages'
import { selectOption } from '../../../test/utils/testUtils'
import { restoreViewport, setViewportWidth, VIEWPORT } from '../../../test/utils/viewport'
import { pickerInput } from '../../../test/utils/pickers'
import {
  SAVINGS,
  renderDialog,
  recordCreates,
  fillExpense,
  toggle,
} from './EntryDialog.testSupport'

describe('EntryDialog', () => {
  beforeEach(() => setViewportWidth(VIEWPORT.desktop))
  afterEach(restoreViewport)

  describe('saving', () => {
    // Three full create flows in one open dialog (about 25 interactions): 2.4-5.0 s on CI, so the
    // 5 s default flaked (#346). The length is what the test asserts, so it is not split.
    it('saves a transaction, a transfer and an income in one open dialog, three times', async () => {
      const sent = recordCreates()
      const { user, onClose } = renderDialog()

      await fillExpense(user)
      await user.click(screen.getByRole('button', { name: 'Add and new' }))
      await waitFor(() => expect(sent).toHaveLength(1))
      // The dialog stays open, with the date, account and payment method kept and the rest cleared.
      expect(onClose).not.toHaveBeenCalled()
      expect(screen.getByRole('spinbutton', { name: 'Amount' })).toHaveValue(null)
      expect(screen.getByRole('combobox', { name: 'Description' })).toHaveValue('')
      expect(screen.getByRole('combobox', { name: 'Account' })).toHaveTextContent(
        seedCheckingAccount.name,
      )
      expect(screen.getByRole('combobox', { name: 'Payment Method' })).toHaveTextContent(
        seedDebitCardPaymentMethod.name,
      )
      expect(screen.getByRole('combobox', { name: 'Category' })).not.toHaveTextContent(
        seedGroceriesCategory.name,
      )

      await user.click(toggle('Transfer'))
      await selectOption(user, 'To Account', SAVINGS)
      await user.type(screen.getByRole('spinbutton', { name: 'Amount' }), '40')
      await user.type(screen.getByRole('combobox', { name: 'Description' }), 'Move to savings')
      await user.click(screen.getByRole('button', { name: 'Add and new' }))
      await waitFor(() => expect(sent).toHaveLength(2))
      expect(onClose).not.toHaveBeenCalled()

      await user.click(toggle('Income'))
      await user.type(screen.getByRole('spinbutton', { name: 'Amount' }), '300')
      await selectOption(user, 'Category', seedSalaryCategory.name)
      await user.type(screen.getByRole('combobox', { name: 'Description' }), 'Bonus')
      await user.click(screen.getByRole('button', { name: 'Add' }))

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
      expect(sent.map((s) => s.kind)).toEqual(['transaction', 'transfer', 'transaction'])
      expect(sent[0].body).toMatchObject({
        categoryId: seedGroceriesCategory.id,
        accountId: seedCheckingAccount.id,
        description: 'Coffee run',
      })
      expect(sent[1].body).toMatchObject({
        fromAccountId: seedCheckingAccount.id,
        toAccountId: seedAccounts[2].id,
        amount: 40,
        date: sent[0].body.date,
      })
      expect(sent[2].body).toMatchObject({
        categoryId: seedSalaryCategory.id,
        accountId: seedCheckingAccount.id,
        paymentMethodId: seedDebitCardPaymentMethod.id,
        amount: 300,
        date: sent[0].body.date,
      })
    }, 15_000)

    it('Add closes the dialog after one save', async () => {
      const sent = recordCreates()
      const { user, onClose } = renderDialog()
      await fillExpense(user)

      await user.click(screen.getByRole('button', { name: 'Add' }))

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
      expect(sent).toHaveLength(1)
    })

    it('Enter in a field submits Add (closing the dialog), not Add and new', async () => {
      const sent = recordCreates()
      const { user, onClose } = renderDialog()
      await fillExpense(user)

      await user.type(screen.getByRole('combobox', { name: 'Description' }), '{Enter}')

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
      expect(sent).toHaveLength(1)
    })

    it('marks every required field, hints at it, and keeps Add disabled until all are filled', async () => {
      const { user } = renderDialog()
      await screen.findByRole('spinbutton', { name: 'Amount' })

      expect(screen.getByText('Fields marked * are required')).toBeInTheDocument()
      expect(pickerInput(/^Date/)).toBeRequired()
      expect(screen.getByRole('spinbutton', { name: 'Amount' })).toBeRequired()
      expect(screen.getByRole('combobox', { name: 'Description' })).toBeRequired()
      for (const name of ['Category', 'Account', 'Payment Method']) {
        expect(screen.getByRole('combobox', { name })).toHaveTextContent(`${name} *`)
      }

      await fillExpense(user)
      await selectOption(user, 'Payment Method', seedDebitCardPaymentMethod.name)
      expect(screen.getByRole('button', { name: 'Add' })).toBeEnabled()
      // Leaving only the payment method empty is what used to disable Add with no visible reason.
      await user.click(toggle('Transfer'))
      await user.click(toggle('Expense'))
      expect(screen.getByRole('button', { name: 'Add' })).toBeEnabled()
    })

    it('does nothing on Enter while the form is not valid', async () => {
      const sent = recordCreates()
      const { user, onClose } = renderDialog()
      await user.type(await screen.findByRole('combobox', { name: 'Description' }), 'x{Enter}')

      expect(screen.getByRole('button', { name: 'Add' })).toBeDisabled()
      expect(sent).toHaveLength(0)
      expect(onClose).not.toHaveBeenCalled()
    })

    it('shows a failed save inside the open dialog and keeps it open', async () => {
      server.use(transactionClosedAccountConflictHandler)
      const { user, onClose } = renderDialog()
      await fillExpense(user)

      await user.click(screen.getByRole('button', { name: 'Add and new' }))

      expect(
        await within(screen.getByRole('dialog')).findByText(
          resolveErrorMessage('urn:my-finances:error:account-closed'),
        ),
      ).toBeInTheDocument()
      expect(onClose).not.toHaveBeenCalled()
      expect(screen.getByRole('combobox', { name: 'Description' })).toHaveValue('Coffee run')
    })

    it('closes on Cancel and on Esc', async () => {
      const { user, onClose } = renderDialog()
      await screen.findByRole('spinbutton', { name: 'Amount' })

      await user.click(screen.getByRole('button', { name: 'Cancel' }))
      expect(onClose).toHaveBeenCalledTimes(1)
      await user.keyboard('{Escape}')
      expect(onClose).toHaveBeenCalledTimes(2)
    })
  })
})
