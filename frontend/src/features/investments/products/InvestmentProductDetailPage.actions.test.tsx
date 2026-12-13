import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { server } from '../../../mocks/server'
import { seedInvestmentAccount } from '../../../mocks/handlers/accounts'
import type { Account } from '../../../api/accounts/accounts'
import {
  investmentProductDeleteConflictHandler,
  investmentProductEditConflictHandler,
} from '../../../mocks/handlers/investmentProducts'
import {
  investmentHoldingCloseConflictHandler,
  investmentHoldingCreateConflictHandler,
  investmentHoldingDeleteConflictHandler,
} from '../../../mocks/handlers/investmentHoldings'
import { resolveErrorMessage } from '../../../test/utils/errorMessages'
import { selectOption } from '../../../test/utils/testUtils'
import { restoreViewport, setViewportWidth, VIEWPORT } from '../../../test/utils/viewport'
import { renderDetail } from './InvestmentProductDetailPage.testSupport'

describe('InvestmentProductDetailPage actions', () => {
  beforeEach(() => setViewportWidth(VIEWPORT.desktop))
  afterEach(restoreViewport)

  const secondBroker: Account = {
    ...seedInvestmentAccount,
    id: 'acct-inv-2',
    name: 'Second Broker',
  }

  /** The Selic product's only holding has no history, so it can be deleted, then the product. */
  async function deleteSelicHolding(user: ReturnType<typeof userEvent.setup>) {
    await screen.findByRole('heading', { name: 'Tesouro Selic 2029' })
    await user.click(await screen.findByRole('button', { name: 'Delete holding' }))
    const confirm = within(await screen.findByRole('dialog'))
    await user.click(confirm.getByRole('button', { name: 'Delete holding' }))
  }

  describe('product', () => {
    it('edits the name from the dialog and shows it in the heading', async () => {
      const user = userEvent.setup({ delay: null })
      renderDetail()
      await screen.findByRole('heading', { name: 'Bitcoin' })

      await user.click(screen.getByRole('button', { name: 'Edit product' }))
      const dialog = within(await screen.findByRole('dialog', { name: 'Edit product' }))
      const name = dialog.getByRole('textbox', { name: 'Product name' })
      expect(name).toHaveValue('Bitcoin')
      await user.clear(name)
      await user.type(name, 'Bitcoin Core')
      await user.click(dialog.getByRole('button', { name: 'Save' }))

      expect(await screen.findByRole('heading', { name: 'Bitcoin Core' })).toBeInTheDocument()
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    })

    it('keeps the edit dialog open and shows the error inside it when the save is rejected', async () => {
      const user = userEvent.setup({ delay: null })
      server.use(investmentProductEditConflictHandler)
      renderDetail()
      await screen.findByRole('heading', { name: 'Bitcoin' })

      await user.click(screen.getByRole('button', { name: 'Edit product' }))
      const dialog = within(await screen.findByRole('dialog', { name: 'Edit product' }))
      await user.click(dialog.getByRole('button', { name: 'Save' }))

      expect(
        await dialog.findByText(
          resolveErrorMessage('urn:my-finances:error:investment-product-name-already-exists'),
        ),
      ).toBeInTheDocument()
      expect(screen.getByRole('dialog', { name: 'Edit product' })).toBeInTheDocument()
    })

    it('hides Delete product while the product has a holding', async () => {
      renderDetail()
      await screen.findByRole('heading', { name: 'Bitcoin' })
      await screen.findByRole('button', { name: 'Close holding' })

      expect(screen.queryByRole('button', { name: 'Delete product' })).not.toBeInTheDocument()
    })

    it('deletes a product with no holdings after confirming, and lands on the Products tab of Investments', async () => {
      const user = userEvent.setup({ delay: null })
      renderDetail('iprod-selic')
      await deleteSelicHolding(user)

      await user.click(await screen.findByRole('button', { name: 'Delete product' }))
      const confirm = within(await screen.findByRole('dialog'))
      expect(confirm.getByText('Delete Tesouro Selic 2029?')).toBeInTheDocument()
      await user.click(confirm.getByRole('button', { name: 'Delete product' }))

      expect(await screen.findByText('Investments page?tab=products')).toBeInTheDocument()
    })

    it('shows the error inside the confirmation, which stays open, when the product delete is rejected', async () => {
      const user = userEvent.setup({ delay: null })
      server.use(investmentProductDeleteConflictHandler)
      renderDetail('iprod-selic')
      await deleteSelicHolding(user)

      await user.click(await screen.findByRole('button', { name: 'Delete product' }))
      const dialog = await screen.findByRole('dialog')
      await user.click(within(dialog).getByRole('button', { name: 'Delete product' }))

      expect(
        await within(dialog).findByText(
          resolveErrorMessage('urn:my-finances:error:investment-product-has-holdings'),
        ),
      ).toBeInTheDocument()
      expect(dialog).toBeInTheDocument()
      expect(screen.getAllByRole('alert')).toHaveLength(1)
      expect(screen.queryByText(/^Investments page/)).not.toBeInTheDocument()
    })
  })

  describe('holdings', () => {
    it('disables Add holding when every investment account already holds the product', async () => {
      renderDetail()
      await screen.findByRole('button', { name: 'Close holding' })

      expect(screen.getByRole('button', { name: 'Add holding' })).toBeDisabled()
    })

    it('adds a holding in another investment account and lists it', async () => {
      const user = userEvent.setup({ delay: null })
      renderDetail('iprod-btc', [secondBroker])
      await screen.findByRole('button', { name: 'Close holding' })
      const holdings = screen.getByRole('table', { name: 'Holdings' })

      await user.click(screen.getByRole('button', { name: 'Add holding' }))
      const dialog = within(await screen.findByRole('dialog', { name: 'Add holding' }))
      // The submit button stays disabled until an account is picked.
      expect(dialog.getByRole('button', { name: 'Add holding' })).toBeDisabled()
      await selectOption(user, 'Account', 'Second Broker', dialog)
      await user.click(dialog.getByRole('button', { name: 'Add holding' }))

      expect(await within(holdings).findByText('Second Broker')).toBeInTheDocument()
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    })

    it('switches the selected holding when its row is clicked', async () => {
      const user = userEvent.setup({ delay: null })
      renderDetail('iprod-btc', [secondBroker])
      await screen.findByRole('button', { name: 'Close holding' })
      const holdings = screen.getByRole('table', { name: 'Holdings' })
      await user.click(screen.getByRole('button', { name: 'Add holding' }))
      const dialog = within(await screen.findByRole('dialog', { name: 'Add holding' }))
      await selectOption(user, 'Account', 'Second Broker', dialog)
      await user.click(dialog.getByRole('button', { name: 'Add holding' }))

      // The new holding becomes the selected one.
      expect(await screen.findByText('Current value (Second Broker)')).toBeInTheDocument()

      await user.click(within(holdings).getByText(seedInvestmentAccount.name))

      expect(
        await screen.findByText(`Current value (${seedInvestmentAccount.name})`),
      ).toBeInTheDocument()
    })

    it('keeps the add dialog open and shows the error inside it when the holding is rejected', async () => {
      const user = userEvent.setup({ delay: null })
      server.use(investmentHoldingCreateConflictHandler)
      renderDetail('iprod-btc', [secondBroker])
      await screen.findByRole('button', { name: 'Close holding' })

      await user.click(screen.getByRole('button', { name: 'Add holding' }))
      const dialog = within(await screen.findByRole('dialog', { name: 'Add holding' }))
      await selectOption(user, 'Account', 'Second Broker', dialog)
      await user.click(dialog.getByRole('button', { name: 'Add holding' }))

      expect(
        await dialog.findByText(
          resolveErrorMessage('urn:my-finances:error:investment-holding-already-exists'),
        ),
      ).toBeInTheDocument()
      expect(screen.getByRole('dialog', { name: 'Add holding' })).toBeInTheDocument()
    })

    it('closes a holding after confirming and marks it Closed', async () => {
      const user = userEvent.setup({ delay: null })
      renderDetail()
      const holdings = await screen.findByRole('table', { name: 'Holdings' })
      expect(await within(holdings).findByText('Open')).toBeInTheDocument()

      await user.click(within(holdings).getByRole('button', { name: 'Close holding' }))
      const confirm = within(await screen.findByRole('dialog'))
      expect(
        confirm.getByText(`Close this holding at ${seedInvestmentAccount.name}?`),
      ).toBeInTheDocument()
      expect(confirm.getByText('It leaves the snapshot sheet.')).toBeInTheDocument()
      await user.click(confirm.getByRole('button', { name: 'Close holding' }))

      expect(await within(holdings).findByText('Closed')).toBeInTheDocument()
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(within(holdings).getByRole('button', { name: 'Close holding' })).toBeDisabled()
    })

    it('shows the error inside the confirmation, which stays open, when the close is rejected', async () => {
      const user = userEvent.setup({ delay: null })
      server.use(investmentHoldingCloseConflictHandler)
      renderDetail()
      const holdings = await screen.findByRole('table', { name: 'Holdings' })
      await within(holdings).findByText('Open')

      await user.click(within(holdings).getByRole('button', { name: 'Close holding' }))
      const dialog = await screen.findByRole('dialog')
      await user.click(within(dialog).getByRole('button', { name: 'Close holding' }))

      expect(
        await within(dialog).findByText(
          resolveErrorMessage('urn:my-finances:error:investment-holding-already-closed'),
        ),
      ).toBeInTheDocument()
      expect(dialog).toBeInTheDocument()
      // The page banner is hidden behind the dialog, so the message exists once.
      expect(screen.getAllByRole('alert')).toHaveLength(1)
      expect(within(holdings).getByText('Open')).toBeInTheDocument()
    })

    it('Cancel after a rejected close leaves no old error in the next dialog or on the page', async () => {
      const user = userEvent.setup({ delay: null })
      server.use(investmentHoldingCloseConflictHandler)
      renderDetail()
      const holdings = await screen.findByRole('table', { name: 'Holdings' })
      await within(holdings).findByText('Open')
      const message = resolveErrorMessage('urn:my-finances:error:investment-holding-already-closed')
      await user.click(within(holdings).getByRole('button', { name: 'Close holding' }))
      const closeDialog = await screen.findByRole('dialog')
      await user.click(within(closeDialog).getByRole('button', { name: 'Close holding' }))
      await within(closeDialog).findByText(message)

      await user.click(within(closeDialog).getByRole('button', { name: 'Cancel' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(screen.queryByText(message)).not.toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Edit notes' }))
      const notes = await screen.findByRole('dialog', { name: 'Edit holding notes' })

      expect(within(notes).queryByRole('alert')).not.toBeInTheDocument()
      expect(screen.queryByText(message)).not.toBeInTheDocument()
    })

    it('hides Delete holding for a holding with history', async () => {
      renderDetail()
      await screen.findByRole('button', { name: 'Close holding' })

      expect(screen.queryByRole('button', { name: 'Delete holding' })).not.toBeInTheDocument()
    })

    it('deletes a holding with no history after confirming', async () => {
      const user = userEvent.setup({ delay: null })
      renderDetail('iprod-selic')
      const holdings = await screen.findByRole('table', { name: 'Holdings' })

      await deleteSelicHolding(user)

      expect(await within(holdings).findByText('No holdings yet.')).toBeInTheDocument()
    })

    it('shows the error inside the confirmation, which stays open, when the delete is rejected', async () => {
      const user = userEvent.setup({ delay: null })
      server.use(investmentHoldingDeleteConflictHandler)
      renderDetail('iprod-selic')
      const holdings = await screen.findByRole('table', { name: 'Holdings' })

      await deleteSelicHolding(user)

      const dialog = await screen.findByRole('dialog')
      expect(
        await within(dialog).findByText(
          resolveErrorMessage('urn:my-finances:error:investment-holding-has-history'),
        ),
      ).toBeInTheDocument()
      expect(screen.getAllByRole('alert')).toHaveLength(1)
      expect(within(holdings).getByText('Open')).toBeInTheDocument()
    })

    it('edits a holding note and shows it again when reopened', async () => {
      const user = userEvent.setup({ delay: null })
      renderDetail()
      await screen.findByRole('button', { name: 'Edit notes' })

      await user.click(screen.getByRole('button', { name: 'Edit notes' }))
      const dialog = within(await screen.findByRole('dialog', { name: 'Edit holding notes' }))
      await user.type(dialog.getByRole('textbox', { name: 'Additional notes' }), 'Long term')
      await user.click(dialog.getByRole('button', { name: 'Save' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

      await user.click(screen.getByRole('button', { name: 'Edit notes' }))
      const reopened = within(await screen.findByRole('dialog', { name: 'Edit holding notes' }))
      expect(reopened.getByRole('textbox', { name: 'Additional notes' })).toHaveValue('Long term')
      await user.click(reopened.getByRole('button', { name: 'Cancel' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    })
  })
})
