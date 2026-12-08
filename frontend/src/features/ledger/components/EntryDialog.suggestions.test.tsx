import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { server } from '../../../mocks/server'
import { seedAccounts, seedCheckingAccount } from '../../../mocks/handlers/accounts'
import { seedCategories, seedGroceriesCategory } from '../../../mocks/handlers/categories'
import { seedDebitCardPaymentMethod } from '../../../mocks/handlers/paymentMethods'
import { seedGroceriesTransaction } from '../../../mocks/handlers/transactions'
import { selectOption } from '../../../test/utils/testUtils'
import { restoreViewport, setViewportWidth, VIEWPORT } from '../../../test/utils/viewport'
import { renderDialog, toggle } from './EntryDialog.testSupport'

describe('EntryDialog', () => {
  beforeEach(() => setViewportWidth(VIEWPORT.desktop))
  afterEach(restoreViewport)

  describe('description suggestions (F042)', () => {
    const OTHER_EXPENSE = seedCategories.find((c) => c.name === 'Other Expense')!
    const NUBANK = seedAccounts[2]

    /** One extra expense row: "Weekly groceries" also seen in Other Expense on the card. */
    function withOtherExpenseRow() {
      server.use(
        http.get('/api/transactions/description-suggestions', () =>
          HttpResponse.json([
            {
              description: 'Weekly groceries big',
              categoryId: OTHER_EXPENSE.id,
              accountId: NUBANK.id,
              paymentMethodId: 'pm-2',
              vehicleId: null,
              fuelType: null,
            },
          ]),
        ),
      )
    }

    const description = () => screen.getByRole('combobox', { name: 'Description' })

    it('lists a saved expense from one letter with its category, and a pick fills the rest', async () => {
      const { user } = renderDialog()
      await screen.findByRole('spinbutton', { name: 'Amount' })

      await user.type(description(), 'w')
      const option = await screen.findByRole('option', { name: /Weekly groceries/ })
      expect(option).toHaveTextContent(seedGroceriesCategory.name)
      await user.click(option)

      expect(description()).toHaveValue('Weekly groceries')
      expect(screen.getByRole('combobox', { name: 'Category' })).toHaveTextContent(
        seedGroceriesCategory.name,
      )
      expect(screen.getByRole('combobox', { name: 'Account' })).toHaveTextContent(
        seedCheckingAccount.name,
      )
      expect(screen.getByRole('combobox', { name: 'Payment Method' })).toHaveTextContent(
        seedDebitCardPaymentMethod.name,
      )
      expect(screen.getByRole('spinbutton', { name: 'Amount' })).toHaveValue(null)
    })

    it('offers only rows of the entry type', async () => {
      const { user } = renderDialog()
      await screen.findByRole('spinbutton', { name: 'Amount' })

      await user.type(description(), 'monthly')
      expect(screen.queryByRole('option')).not.toBeInTheDocument()

      await user.click(toggle('Income'))
      await user.clear(description())
      await user.type(description(), 'monthly')
      expect(
        await screen.findByRole('option', { name: /Monthly salary deposit/ }),
      ).toBeInTheDocument()
    })

    it('keeps an account the user chose', async () => {
      withOtherExpenseRow()
      const { user } = renderDialog()
      await selectOption(user, 'Account', seedCheckingAccount.name)

      await user.type(description(), 'big')
      await user.click(await screen.findByRole('option', { name: /Weekly groceries big/ }))

      expect(screen.getByRole('combobox', { name: 'Account' })).toHaveTextContent(
        seedCheckingAccount.name,
      )
      expect(screen.getByRole('combobox', { name: 'Category' })).toHaveTextContent(
        OTHER_EXPENSE.name,
      )
    })

    it('changes only the description when editing', async () => {
      withOtherExpenseRow()
      const { user } = renderDialog({
        initialType: undefined,
        editingTransaction: seedGroceriesTransaction,
      })
      await waitFor(() => expect(description()).toHaveValue(seedGroceriesTransaction.description))
      await waitFor(() =>
        expect(screen.getByRole('combobox', { name: 'Category' })).toHaveTextContent(
          seedGroceriesCategory.name,
        ),
      )

      await user.type(description(), ' big')
      await user.click(await screen.findByRole('option', { name: /Weekly groceries big/ }))

      expect(description()).toHaveValue('Weekly groceries big')
      expect(screen.getByRole('combobox', { name: 'Category' })).toHaveTextContent(
        seedGroceriesCategory.name,
      )
      expect(screen.getByRole('combobox', { name: 'Account' })).toHaveTextContent(
        seedCheckingAccount.name,
      )
    })
  })
})
