import { AxiosError } from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { apiClient } from '../../api/core/client'
import { server } from '../../mocks/server'
import { seedGroceriesTransaction } from '../../mocks/handlers/transactions'
import { seedCreditCardPaymentTransfer } from '../../mocks/handlers/transfers'
import { restoreViewport, setViewportWidth, VIEWPORT } from '../../test/utils/viewport'
import { renderLedger, findEntry } from './LedgerPage.testSupport'

/** Opens a row's menu and picks one of its actions. */
async function rowAction(
  user: ReturnType<typeof userEvent.setup>,
  description: string,
  action: 'Edit' | 'Delete',
) {
  const row = await findEntry(description)
  await user.click(row.getByRole('button', { name: `Actions for ${description}` }))
  await user.click(await screen.findByRole('menuitem', { name: action }))
}

describe('LedgerPage', () => {
  // jsdom has no viewport, which MUI treats as the tablet band: pin the desktop layout.
  beforeEach(() => setViewportWidth(VIEWPORT.desktop))
  afterEach(restoreViewport)

  describe('editing', () => {
    it('fetches a transaction by id and opens its dialog prefilled, then saves', async () => {
      const user = userEvent.setup({ delay: null })
      renderLedger()
      await rowAction(user, seedGroceriesTransaction.description, 'Edit')

      const dialog = await screen.findByRole('dialog')
      expect(within(dialog).getByText('Edit transaction')).toBeInTheDocument()
      const description = within(dialog).getByRole('combobox', { name: 'Description' })
      expect(description).toHaveValue(seedGroceriesTransaction.description)
      await user.clear(description)
      await user.type(description, 'Updated note')
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))

      expect(await screen.findByText('Updated note')).toBeInTheDocument()
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    })

    it('fetches a transfer by id and opens the transfer dialog prefilled, then saves', async () => {
      const user = userEvent.setup({ delay: null })
      renderLedger()
      await rowAction(user, seedCreditCardPaymentTransfer.description, 'Edit')

      const dialog = await screen.findByRole('dialog')
      expect(within(dialog).getByText('Edit transfer')).toBeInTheDocument()
      const description = within(dialog).getByRole('combobox', { name: 'Description' })
      expect(description).toHaveValue(seedCreditCardPaymentTransfer.description)
      await user.clear(description)
      await user.type(description, 'Updated transfer')
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))

      expect(await screen.findByText('Updated transfer')).toBeInTheDocument()
    })

    it('Cancel closes the dialog without saving', async () => {
      const user = userEvent.setup({ delay: null })
      renderLedger()
      await rowAction(user, seedGroceriesTransaction.description, 'Edit')

      const dialog = await screen.findByRole('dialog')
      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(screen.getByText(seedGroceriesTransaction.description)).toBeInTheDocument()
    })

    it('reports an entry that vanished before its edit dialog could load', async () => {
      server.use(http.get('/api/transactions/:id', () => new HttpResponse(null, { status: 404 })))
      const user = userEvent.setup({ delay: null })
      renderLedger()
      await rowAction(user, seedGroceriesTransaction.description, 'Edit')

      expect(await screen.findByText(/could not be found/i)).toBeInTheDocument()
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })

  describe('deleting', () => {
    it('deletes a transaction after confirming', async () => {
      const user = userEvent.setup({ delay: null })
      renderLedger()
      await rowAction(user, seedGroceriesTransaction.description, 'Delete')
      await screen.findByText('Delete this transaction?')
      await user.click(screen.getByRole('button', { name: 'Delete transaction' }))

      await waitFor(() =>
        expect(screen.queryByText(seedGroceriesTransaction.description)).not.toBeInTheDocument(),
      )
      // The transfer next to it is untouched.
      expect(screen.getByText(seedCreditCardPaymentTransfer.description)).toBeInTheDocument()
    })

    it('deletes a transfer after confirming, through the transfer endpoint', async () => {
      const user = userEvent.setup({ delay: null })
      renderLedger()
      await rowAction(user, seedCreditCardPaymentTransfer.description, 'Delete')
      await screen.findByText('Delete this transfer?')
      await user.click(screen.getByRole('button', { name: 'Delete transfer' }))

      await waitFor(() =>
        expect(
          screen.queryByText(seedCreditCardPaymentTransfer.description),
        ).not.toBeInTheDocument(),
      )
      expect(screen.getByText(seedGroceriesTransaction.description)).toBeInTheDocument()
    })

    it('shows a timeout inside the confirmation and lets it be cancelled', async () => {
      const adapter = vi.spyOn(apiClient.defaults, 'adapter', 'get')
      const user = userEvent.setup({ delay: null })
      renderLedger()
      await rowAction(user, seedGroceriesTransaction.description, 'Delete')
      const dialog = await screen.findByRole('dialog')
      adapter.mockReturnValue((config) =>
        Promise.reject(new AxiosError('timeout', AxiosError.ETIMEDOUT, config)),
      )
      await user.click(within(dialog).getByRole('button', { name: 'Delete transaction' }))

      expect(await within(dialog).findByText(/took too long to answer/)).toBeInTheDocument()
      expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeEnabled()
      adapter.mockRestore()
    })

    it('shows the error inside the confirmation, which stays open, when the request gets no response', async () => {
      server.use(http.delete('/api/transactions/:id', () => HttpResponse.error()))
      const user = userEvent.setup({ delay: null })
      renderLedger()
      await rowAction(user, seedGroceriesTransaction.description, 'Delete')
      const dialog = await screen.findByRole('dialog')
      await user.click(within(dialog).getByRole('button', { name: 'Delete transaction' }))

      expect(await within(dialog).findByText('Network error')).toBeInTheDocument()
      expect(dialog).toBeInTheDocument()
      // The page banner is hidden behind the dialog, so the message exists once.
      expect(screen.getAllByRole('alert')).toHaveLength(1)
      expect(screen.getByText(seedGroceriesTransaction.description)).toBeInTheDocument()
    })

    it('shows the error inside the confirmation when a transfer delete gets no response', async () => {
      server.use(http.delete('/api/transfers/:id', () => HttpResponse.error()))
      const user = userEvent.setup({ delay: null })
      renderLedger()
      await rowAction(user, seedCreditCardPaymentTransfer.description, 'Delete')
      const dialog = await screen.findByRole('dialog')
      await user.click(within(dialog).getByRole('button', { name: 'Delete transfer' }))

      expect(await within(dialog).findByText('Network error')).toBeInTheDocument()
      expect(dialog).toBeInTheDocument()
    })

    it('Cancel after a failed delete leaves no old error in the next dialog', async () => {
      server.use(http.delete('/api/transactions/:id', () => HttpResponse.error()))
      const user = userEvent.setup({ delay: null })
      renderLedger()
      await rowAction(user, seedGroceriesTransaction.description, 'Delete')
      const dialog = await screen.findByRole('dialog')
      await user.click(within(dialog).getByRole('button', { name: 'Delete transaction' }))
      await within(dialog).findByText('Network error')

      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(screen.queryByText('Network error')).not.toBeInTheDocument()
      await rowAction(user, seedCreditCardPaymentTransfer.description, 'Delete')

      const next = await screen.findByRole('dialog')
      expect(within(next).queryByRole('alert')).not.toBeInTheDocument()
      expect(screen.queryByText('Network error')).not.toBeInTheDocument()
    })
  })
})
