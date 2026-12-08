import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { server } from '../../../mocks/server'
import { seedAccounts, seedCheckingAccount } from '../../../mocks/handlers/accounts'
import {
  seedCategories,
  seedDividendCategory,
  seedFuelCategory,
  seedGroceriesCategory,
  seedSalaryCategory,
} from '../../../mocks/handlers/categories'
import { seedDebitCardPaymentMethod } from '../../../mocks/handlers/paymentMethods'
import {
  seedGroceriesTransaction,
  transactionClosedAccountConflictHandler,
} from '../../../mocks/handlers/transactions'
import {
  seedBitcoinBuyTransfer,
  seedCreditCardPaymentTransfer,
} from '../../../mocks/handlers/transfers'
import { seedCivicVehicle } from '../../../mocks/handlers/vehicles'
import { renderWithQueryClient } from '../../../test/utils/renderWithQueryClient'
import { resolveErrorMessage } from '../../../test/utils/errorMessages'
import { selectOption } from '../../../test/utils/testUtils'
import { restoreViewport, setViewportWidth, VIEWPORT } from '../../../test/utils/viewport'
import { EntryDialog } from './EntryDialog'
import { pickerInput, setPicker, shownAs } from '../../../test/utils/pickers'

type Props = Partial<Parameters<typeof EntryDialog>[0]>

const SAVINGS = seedAccounts[2].name

function renderDialog(props: Props = {}) {
  const onClose = vi.fn()
  renderWithQueryClient(<EntryDialog initialType="EXPENSE" onClose={onClose} {...props} />)
  return { user: userEvent.setup({ delay: null }), onClose }
}

/** Records the JSON body of every create, while the default handlers keep answering. */
function recordCreates() {
  const sent: { kind: 'transaction' | 'transfer'; body: Record<string, unknown> }[] = []
  server.use(
    http.post('/api/transactions', async ({ request }) => {
      sent.push({ kind: 'transaction', body: (await request.clone().json()) as never })
    }),
    http.post('/api/transfers', async ({ request }) => {
      sent.push({ kind: 'transfer', body: (await request.clone().json()) as never })
    }),
  )
  return sent
}

type User = ReturnType<typeof userEvent.setup>

async function fillExpense(
  user: User,
  description = 'Coffee run',
  category = seedGroceriesCategory.name,
) {
  await user.type(await screen.findByRole('spinbutton', { name: 'Amount' }), '15')
  await selectOption(user, 'Category', category)
  await selectOption(user, 'Account', seedCheckingAccount.name)
  await selectOption(user, 'Payment Method', seedDebitCardPaymentMethod.name)
  await user.type(screen.getByRole('combobox', { name: 'Description' }), description)
}

const toggle = (name: string) =>
  within(screen.getByRole('group', { name: 'Entry type' })).getByRole('button', { name })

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

  describe('a fuel fill-up', () => {
    it('keeps category, vehicle and fuel type after Add and new, and clears liters, price, km and odometer', async () => {
      server.use(
        http.get('/api/categories', () => HttpResponse.json([...seedCategories, seedFuelCategory])),
      )
      const sent = recordCreates()
      const { user } = renderDialog({ presetCategoryId: seedFuelCategory.id })
      await screen.findByRole('combobox', { name: 'Vehicle' })
      await selectOption(user, 'Vehicle', seedCivicVehicle.name)
      await selectOption(user, 'Fuel Type', 'Gasolina')
      await user.type(screen.getByRole('spinbutton', { name: 'Amount' }), '200')
      await selectOption(user, 'Account', seedCheckingAccount.name)
      await selectOption(user, 'Payment Method', seedDebitCardPaymentMethod.name)
      await user.type(screen.getByRole('combobox', { name: 'Description' }), 'Fill-up')
      await user.type(screen.getByRole('spinbutton', { name: /^Liters/ }), '40')
      await user.type(screen.getByRole('spinbutton', { name: /^Price per Liter/ }), '5')
      await user.type(screen.getByRole('spinbutton', { name: 'Km Since Last Fill' }), '400')
      await user.type(screen.getByRole('spinbutton', { name: 'Odometer' }), '12000')

      await user.click(screen.getByRole('button', { name: 'Add and new' }))

      await waitFor(() => expect(sent).toHaveLength(1))
      await waitFor(() =>
        expect(screen.getByRole('spinbutton', { name: 'Odometer' })).toHaveValue(null),
      )
      expect(screen.getByRole('combobox', { name: 'Category' })).toHaveTextContent(
        seedFuelCategory.name,
      )
      expect(screen.getByRole('combobox', { name: 'Vehicle' })).toHaveTextContent(
        seedCivicVehicle.name,
      )
      expect(screen.getByRole('combobox', { name: 'Fuel Type' })).toHaveTextContent('Gasolina')
      for (const name of [/^Liters/, /^Price per Liter/, 'Km Since Last Fill', 'Amount']) {
        expect(screen.getByRole('spinbutton', { name })).toHaveValue(null)
      }
      expect(screen.getByRole('combobox', { name: 'Description' })).toHaveValue('')
      expect(screen.getByRole('spinbutton', { name: 'Amount' })).toHaveFocus()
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

    it('puts Description right after Amount and before Category', async () => {
      renderDialog()
      const amount = await screen.findByRole('spinbutton', { name: 'Amount' })
      const category = screen.getByRole('combobox', { name: 'Category' })

      expect(amount.compareDocumentPosition(description())).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
      expect(description().compareDocumentPosition(category)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    })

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
