import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { server } from '../../mocks/server'
import { seedAccounts, seedCheckingAccount } from '../../mocks/handlers/accounts'
import {
  seedCategories,
  seedFuelCategory,
  seedGroceriesCategory,
} from '../../mocks/handlers/categories'
import { seedDebitCardPaymentMethod } from '../../mocks/handlers/paymentMethods'
import {
  seedGroceriesTransaction,
  transactionClosedAccountConflictHandler,
} from '../../mocks/handlers/transactions'
import { resolveErrorMessage } from '../../test/utils/errorMessages'
import { selectOption } from '../../test/utils/testUtils'
import { restoreViewport, setViewportWidth, VIEWPORT } from '../../test/utils/viewport'
import { setPicker } from '../../test/utils/pickers'
import { renderLedger } from './LedgerPage.testSupport'

describe('LedgerPage', () => {
  // jsdom has no viewport, which MUI treats as the tablet band: pin the desktop layout.
  beforeEach(() => setViewportWidth(VIEWPORT.desktop))
  afterEach(restoreViewport)

  describe('adding', () => {
    async function fillAndSubmitTransaction(user: ReturnType<typeof userEvent.setup>) {
      await user.type(await screen.findByRole('spinbutton', { name: 'Amount' }), '15')
      await selectOption(user, 'Category', seedGroceriesCategory.name)
      await selectOption(user, 'Account', seedCheckingAccount.name)
      await selectOption(user, 'Payment Method', seedDebitCardPaymentMethod.name)
      await user.type(screen.getByRole('combobox', { name: 'Description' }), 'Coffee run')
      await user.click(screen.getByRole('button', { name: 'Add' }))
    }

    it.each([VIEWPORT.mobile, VIEWPORT.desktop])(
      'has one New entry button, opening on Expense, at %i px',
      async (width) => {
        setViewportWidth(width)
        const user = userEvent.setup({ delay: null })
        renderLedger()
        await screen.findByText(seedGroceriesTransaction.description)
        expect(screen.queryByRole('button', { name: 'Add' })).not.toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'New entry' }))

        const dialog = await screen.findByRole('dialog')
        expect(within(dialog).getByRole('button', { name: 'Expense' })).toHaveAttribute(
          'aria-pressed',
          'true',
        )
        expect(screen.queryByRole('menu')).not.toBeInTheDocument()
      },
    )

    it('creates a transaction through the New transaction dialog', async () => {
      const user = userEvent.setup({ delay: null })
      renderLedger('/ledger?month=2026-01')
      await screen.findByText(seedGroceriesTransaction.description)

      await user.click(screen.getByRole('button', { name: 'New entry' }))
      expect(await screen.findByRole('heading', { name: 'New entry' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Expense' })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
      await fillAndSubmitTransaction(user)

      // The form date defaults to today (not January), so the row is not in this month's list:
      // the dialog closing without an error is the visible result here.
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })

    it('creates a transfer through the New transfer dialog', async () => {
      const user = userEvent.setup({ delay: null })
      renderLedger('/ledger?month=2026-01')
      await screen.findByText(seedGroceriesTransaction.description)

      await user.click(screen.getByRole('button', { name: 'New entry' }))
      const dialog = await screen.findByRole('dialog')
      await user.click(within(dialog).getByRole('button', { name: 'Transfer' }))
      expect(within(dialog).getByRole('heading', { name: 'New entry' })).toBeInTheDocument()
      expect(within(dialog).getByRole('button', { name: 'Transfer' })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
      const openAccounts = seedAccounts.filter((a) => !a.closed)
      await user.type(await screen.findByRole('spinbutton', { name: 'Amount' }), '15')
      await selectOption(user, 'From Account', openAccounts[0].name)
      await selectOption(user, 'To Account', openAccounts[1].name)
      await user.type(screen.getByRole('combobox', { name: 'Description' }), 'Move to savings')
      setPicker(/^Date/, '2026-01-15')
      await user.click(screen.getByRole('button', { name: 'Add' }))

      expect(await screen.findByText('Move to savings')).toBeInTheDocument()
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    })

    it('shows a save error inside the open transaction dialog', async () => {
      server.use(transactionClosedAccountConflictHandler)
      const user = userEvent.setup({ delay: null })
      renderLedger()
      await screen.findByText(seedGroceriesTransaction.description)

      await user.click(screen.getByRole('button', { name: 'New entry' }))
      await fillAndSubmitTransaction(user)

      const dialog = screen.getByRole('dialog')
      expect(
        await within(dialog).findByText(
          resolveErrorMessage('urn:my-finances:error:account-closed'),
        ),
      ).toBeInTheDocument()
    })

    it('opens the new-transaction dialog with the category from the Fuel page preset', async () => {
      server.use(
        http.get('/api/categories', () => HttpResponse.json([...seedCategories, seedFuelCategory])),
      )
      renderLedger({ pathname: '/ledger', state: { presetCategoryId: seedFuelCategory.id } })

      const dialog = await screen.findByRole('dialog')
      expect(within(dialog).getByRole('button', { name: 'Expense' })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
      expect(await within(dialog).findByRole('combobox', { name: 'Vehicle' })).toBeInTheDocument()
      expect(within(dialog).getByRole('combobox', { name: 'Category' })).toHaveTextContent(
        seedFuelCategory.name,
      )
    })

    it('reveals the fuel fields only for the fuel category (fuel details stay in the dialog)', async () => {
      server.use(
        http.get('/api/categories', () => HttpResponse.json([...seedCategories, seedFuelCategory])),
      )
      const user = userEvent.setup({ delay: null })
      renderLedger()
      await screen.findByText(seedGroceriesTransaction.description)

      await user.click(screen.getByRole('button', { name: 'New entry' }))
      expect(screen.queryByRole('combobox', { name: 'Vehicle' })).not.toBeInTheDocument()
      await selectOption(user, 'Category', seedFuelCategory.name)

      expect(await screen.findByRole('combobox', { name: 'Vehicle' })).toBeInTheDocument()
    })
  })
})
