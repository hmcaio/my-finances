import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { server } from '../../../mocks/server'
import { seedCheckingAccount } from '../../../mocks/handlers/accounts'
import {
  seedCategories,
  seedDividendCategory,
  seedGroceriesCategory,
  seedSalaryCategory,
} from '../../../mocks/handlers/categories'
import { seedGroceriesTransaction } from '../../../mocks/handlers/transactions'
import {
  seedBitcoinBuyTransfer,
  seedCreditCardPaymentTransfer,
} from '../../../mocks/handlers/transfers'
import { selectOption } from '../../../test/utils/testUtils'
import { restoreViewport, setViewportWidth, VIEWPORT } from '../../../test/utils/viewport'
import { pickerInput, setPicker, shownAs } from '../../../test/utils/pickers'
import { SAVINGS, renderDialog, type User, toggle } from './EntryDialog.testSupport'

describe('EntryDialog', () => {
  beforeEach(() => setViewportWidth(VIEWPORT.desktop))
  afterEach(restoreViewport)

  describe('the type toggle', () => {
    it('opens on the given type with Expense, Income and Transfer to pick from', async () => {
      renderDialog({ initialType: 'TRANSFER' })

      expect(await screen.findByRole('heading', { name: 'New entry' })).toBeInTheDocument()
      expect(toggle('Transfer')).toHaveAttribute('aria-pressed', 'true')
      expect(toggle('Expense')).toHaveAttribute('aria-pressed', 'false')
      expect(toggle('Income')).toHaveAttribute('aria-pressed', 'false')
      expect(await screen.findByRole('combobox', { name: 'From Account' })).toBeInTheDocument()
    })

    it('offers only expense categories on Expense and only income categories on Income', async () => {
      const { user } = renderDialog()
      await screen.findByRole('spinbutton', { name: 'Amount' })

      await user.click(screen.getByRole('combobox', { name: 'Category' }))
      const expenseOptions = (await screen.findAllByRole('option')).map((o) => o.textContent)
      await user.keyboard('{Escape}')
      expect(expenseOptions).toEqual(
        expect.arrayContaining(['Category *', seedGroceriesCategory.name, 'Other Expense']),
      )
      expect(expenseOptions).not.toContain(seedSalaryCategory.name)

      await user.click(toggle('Income'))
      await user.click(screen.getByRole('combobox', { name: 'Category' }))
      const incomeOptions = (await screen.findAllByRole('option')).map((o) => o.textContent)
      expect(incomeOptions).toEqual(
        expect.arrayContaining([seedSalaryCategory.name, 'Other Income']),
      )
      expect(incomeOptions).not.toContain(seedGroceriesCategory.name)
    })

    it('clears a category of the other type when switching from Expense to Income', async () => {
      const { user } = renderDialog()
      await selectOption(user, 'Category', seedGroceriesCategory.name)
      expect(screen.getByRole('combobox', { name: 'Category' })).toHaveTextContent(
        seedGroceriesCategory.name,
      )

      await user.click(toggle('Income'))

      expect(screen.getByRole('combobox', { name: 'Category' })).not.toHaveTextContent(
        seedGroceriesCategory.name,
      )
    })

    it('carries date and account from the transaction to the transfer and back', async () => {
      const { user } = renderDialog()
      await selectOption(user, 'Account', seedCheckingAccount.name)
      setPicker(/^Date/, '2026-01-14')

      await user.click(toggle('Transfer'))
      expect(pickerInput(/^Date/)).toHaveValue(shownAs('2026-01-14'))
      expect(screen.getByRole('combobox', { name: 'From Account' })).toHaveTextContent(
        seedCheckingAccount.name,
      )
      setPicker(/^Date/, '2026-01-16')
      await selectOption(user, 'From Account', SAVINGS)

      await user.click(toggle('Income'))
      expect(pickerInput(/^Date/)).toHaveValue(shownAs('2026-01-16'))
      expect(screen.getByRole('combobox', { name: 'Account' })).toHaveTextContent(SAVINGS)
    })
  })

  describe('the dividend category (issue #321)', () => {
    beforeEach(() =>
      server.use(
        http.get('/api/categories', () =>
          HttpResponse.json([...seedCategories, seedDividendCategory]),
        ),
      ),
    )

    const dividend = {
      ...seedGroceriesTransaction,
      categoryId: seedDividendCategory.id,
      type: 'INCOME' as const,
      investmentHoldingId: 'holding-1',
    }

    async function categoryOptions(user: User) {
      await user.click(await screen.findByRole('combobox', { name: 'Category' }))
      return (await screen.findAllByRole('option')).map((o) => o.textContent)
    }

    it('is not offered for a new income', async () => {
      const { user } = renderDialog({ initialType: 'INCOME' })

      const options = await categoryOptions(user)

      expect(options).toContain(seedSalaryCategory.name)
      expect(options).not.toContain(seedDividendCategory.name)
    })

    it('is not offered when editing another income', async () => {
      const { user } = renderDialog({
        initialType: undefined,
        editingTransaction: {
          ...seedGroceriesTransaction,
          categoryId: seedSalaryCategory.id,
          type: 'INCOME',
        },
      })

      expect(await categoryOptions(user)).not.toContain(seedDividendCategory.name)
    })

    async function saveEdit(user: User) {
      const bodies: Record<string, unknown>[] = []
      server.use(
        http.patch('/api/transactions/:id', async ({ request }) => {
          bodies.push((await request.json()) as Record<string, unknown>)
          return HttpResponse.json(dividend)
        }),
      )
      await user.click(screen.getByRole('button', { name: 'Save changes' }))
      await waitFor(() => expect(bodies).toHaveLength(1))
      return bodies[0]
    }

    it('keeps the holding when a dividend is edited', async () => {
      const { user } = renderDialog({ initialType: undefined, editingTransaction: dividend })
      const description = await screen.findByRole('combobox', { name: 'Description' })
      await waitFor(() =>
        expect(screen.getByRole('combobox', { name: 'Category' })).toHaveTextContent(
          seedDividendCategory.name,
        ),
      )
      await user.clear(description)
      await user.type(description, 'Updated')

      expect((await saveEdit(user)).investmentHoldingId).toBe('holding-1')
    })

    it('drops the holding when a dividend moves to another category', async () => {
      const { user } = renderDialog({ initialType: undefined, editingTransaction: dividend })
      await screen.findByRole('combobox', { name: 'Description' })
      await selectOption(user, 'Category', seedSalaryCategory.name)

      expect(await saveEdit(user)).not.toHaveProperty('investmentHoldingId')
    })
  })

  describe('trade confirmations and edit mode', () => {
    it('offers no Add and new for a trade confirmation', async () => {
      const { user } = renderDialog({ initialType: 'TRANSFER' })

      await user.click(await screen.findByRole('button', { name: 'Trade confirmation' }))

      expect(screen.queryByRole('button', { name: 'Add and new' })).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument()
    })

    it('edits a transaction with the type fixed: no toggle, one Save changes button', async () => {
      const { user, onClose } = renderDialog({
        initialType: undefined,
        editingTransaction: seedGroceriesTransaction,
      })

      const dialog = await screen.findByRole('dialog')
      expect(within(dialog).getByRole('heading', { name: 'Edit transaction' })).toBeInTheDocument()
      expect(screen.queryByRole('group', { name: 'Entry type' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Add and new' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Add' })).not.toBeInTheDocument()
      const description = within(dialog).getByRole('combobox', { name: 'Description' })
      expect(description).toHaveValue(seedGroceriesTransaction.description)
      await user.clear(description)
      await user.type(description, 'Updated note')
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
    })

    it('edits an income with the income categories only', async () => {
      const { user } = renderDialog({
        initialType: undefined,
        editingTransaction: {
          ...seedGroceriesTransaction,
          categoryId: seedSalaryCategory.id,
          type: 'INCOME',
        },
      })

      await user.click(await screen.findByRole('combobox', { name: 'Category' }))

      expect(
        await screen.findByRole('option', { name: seedSalaryCategory.name }),
      ).toBeInTheDocument()
      expect(
        screen.queryByRole('option', { name: seedGroceriesCategory.name }),
      ).not.toBeInTheDocument()
    })

    it('edits a transfer with the type fixed: no toggle, one Save changes button', async () => {
      renderDialog({ initialType: undefined, editingTransfer: seedCreditCardPaymentTransfer })

      const dialog = await screen.findByRole('dialog')
      await within(dialog).findByRole('button', { name: 'Save changes' })
      expect(within(dialog).getByRole('heading', { name: 'Edit transfer' })).toBeInTheDocument()
      expect(screen.queryByRole('group', { name: 'Entry type' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Add and new' })).not.toBeInTheDocument()
      expect(within(dialog).getByRole('button', { name: 'Save changes' })).toBeInTheDocument()
    })

    it('still edits a trade confirmation', async () => {
      renderDialog({ initialType: undefined, editingTransfer: seedBitcoinBuyTransfer })

      expect(await screen.findByRole('group', { name: 'Trade lines' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Add and new' })).not.toBeInTheDocument()
    })
  })
})
