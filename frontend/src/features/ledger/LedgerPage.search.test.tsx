import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { seedGroceriesTransaction } from '../../mocks/handlers/transactions'
import {
  seedBitcoinBuyTransfer,
  seedCreditCardPaymentTransfer,
} from '../../mocks/handlers/transfers'
import { restoreViewport, setViewportWidth, VIEWPORT } from '../../test/utils/viewport'
import { renderLedger, url } from './LedgerPage.testSupport'

describe('LedgerPage', () => {
  // jsdom has no viewport, which MUI treats as the tablet band: pin the desktop layout.
  beforeEach(() => setViewportWidth(VIEWPORT.desktop))
  afterEach(restoreViewport)

  describe('search', () => {
    it('debounces typing into the URL (about 300 ms) and narrows the list', async () => {
      const user = userEvent.setup({ delay: null })
      renderLedger()
      await screen.findByText(seedGroceriesTransaction.description)

      await user.type(screen.getByRole('textbox', { name: 'Search' }), 'salary')
      // Nothing is written while typing; the URL follows once the typing pauses.
      expect(url()).toBe('/ledger?month=2026-01')
      await waitFor(() => expect(url()).toBe('/ledger?month=2026-01&q=salary'))

      await waitFor(() =>
        expect(screen.queryByText(seedGroceriesTransaction.description)).toBeNull(),
      )
      expect(screen.getByText('Monthly salary deposit')).toBeInTheDocument()
    })

    it('ignores case and accents', async () => {
      const user = userEvent.setup({ delay: null })
      renderLedger()
      await screen.findByText(seedCreditCardPaymentTransfer.description)

      await user.type(screen.getByRole('textbox', { name: 'Search' }), 'CRÉDIT')

      await waitFor(() =>
        expect(screen.queryByText(seedGroceriesTransaction.description)).toBeNull(),
      )
      expect(screen.getByText(seedCreditCardPaymentTransfer.description)).toBeInTheDocument()
    })

    it('replaces the history entry instead of pushing one per search', async () => {
      const user = userEvent.setup({ delay: null })
      renderLedger()
      await screen.findByText(seedGroceriesTransaction.description)
      const pushed = vi.spyOn(window.history, 'pushState')

      await user.type(screen.getByRole('textbox', { name: 'Search' }), 'sal')
      await waitFor(() => expect(url()).toContain('q=sal'))

      expect(pushed).not.toHaveBeenCalled()
      pushed.mockRestore()
    })

    it('limits the search box to 100 characters', async () => {
      renderLedger()

      expect(await screen.findByRole('textbox', { name: 'Search' })).toHaveAttribute(
        'maxlength',
        '100',
      )
    })

    it('clears with the clear button', async () => {
      const user = userEvent.setup({ delay: null })
      renderLedger('/ledger?month=2026-01&q=salary')
      await screen.findByText('Monthly salary deposit')

      await user.click(screen.getByRole('button', { name: 'Clear search' }))

      await waitFor(() => expect(url()).toBe('/ledger?month=2026-01'))
      expect(screen.getByRole('textbox', { name: 'Search' })).toHaveValue('')
      expect(await screen.findByText(seedGroceriesTransaction.description)).toBeInTheDocument()
    })

    it('offers "Search all time" when a search finds nothing in the period, and it finds the row', async () => {
      const user = userEvent.setup({ delay: null })
      renderLedger('/ledger?month=2026-01&q=bitcoin')

      expect(await screen.findByText('No matches in this period.')).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Search all time' }))

      expect(url()).toBe('/ledger?scope=range&q=bitcoin')
      expect(await screen.findAllByText(seedBitcoinBuyTransfer.description)).not.toHaveLength(0)
      expect(screen.queryByRole('button', { name: 'Search all time' })).not.toBeInTheDocument()
    })

    it('does not offer "Search all time" when already searching all time', async () => {
      renderLedger('/ledger?scope=range&q=zzzz')

      expect(await screen.findByText('No matches in this period.')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Search all time' })).not.toBeInTheDocument()
    })

    it('does not offer "Search all time" for an empty period without a search', async () => {
      renderLedger('/ledger?month=2020-01')

      expect(await screen.findByText('No transactions or transfers found.')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Search all time' })).not.toBeInTheDocument()
    })
  })
})
