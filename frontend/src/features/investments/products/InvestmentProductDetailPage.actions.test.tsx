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
import { findHoldingCard, openMenu, renderDetail } from './InvestmentProductDetailPage.testSupport'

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
    await openMenu(user, seedInvestmentAccount.name)
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }))
    const confirm = within(await screen.findByRole('dialog'))
    await user.click(confirm.getByRole('button', { name: 'Delete holding' }))
  }

  /** The product's own menu item. */
  async function chooseProductAction(
    user: ReturnType<typeof userEvent.setup>,
    product: string,
    action: string,
  ) {
    await openMenu(user, product)
    await user.click(screen.getByRole('menuitem', { name: action }))
  }

  /** An item of the menu on the investment account's holding card. */
  async function chooseHoldingAction(user: ReturnType<typeof userEvent.setup>, action: string) {
    await openMenu(user, seedInvestmentAccount.name)
    await user.click(screen.getByRole('menuitem', { name: action }))
  }

  const holdingCard = () => findHoldingCard(seedInvestmentAccount.name)

  describe('product', () => {
    it('edits the name from the dialog and shows it in the heading', async () => {
      const user = userEvent.setup({ delay: null })
      renderDetail()
      await chooseProductAction(user, 'Bitcoin', 'Edit')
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
      await chooseProductAction(user, 'Bitcoin', 'Edit')
      const dialog = within(await screen.findByRole('dialog', { name: 'Edit product' }))
      await user.click(dialog.getByRole('button', { name: 'Save' }))

      expect(
        await dialog.findByText(
          resolveErrorMessage('urn:my-finances:error:investment-product-name-already-exists'),
        ),
      ).toBeInTheDocument()
      expect(screen.getByRole('dialog', { name: 'Edit product' })).toBeInTheDocument()
    })

    it('offers no Delete while the product has a holding', async () => {
      const user = userEvent.setup({ delay: null })
      renderDetail('iprod-btc', [], '?tab=holdings')
      await holdingCard()
      // The line that introduces the cards is body2, like other intros (#377).
      expect(screen.getByText('Accounts this product is held in')).toHaveClass(
        'MuiTypography-body2',
      )

      await openMenu(user, 'Bitcoin')

      expect(screen.getByRole('menuitem', { name: 'Edit' })).toBeInTheDocument()
      expect(screen.queryByRole('menuitem', { name: 'Delete' })).not.toBeInTheDocument()
    })

    it('deletes a product with no holdings after confirming, and lands on the Products tab of Investments', async () => {
      const user = userEvent.setup({ delay: null })
      renderDetail('iprod-selic', [], '?tab=holdings')
      await deleteSelicHolding(user)
      await screen.findByText('No holdings yet.')

      await chooseProductAction(user, 'Tesouro Selic 2029', 'Delete')
      const confirm = within(await screen.findByRole('dialog'))
      expect(confirm.getByText('Delete Tesouro Selic 2029?')).toBeInTheDocument()
      await user.click(confirm.getByRole('button', { name: 'Delete product' }))

      expect(await screen.findByText('Investments page?tab=products')).toBeInTheDocument()
    })

    it('shows the error inside the confirmation, which stays open, when the product delete is rejected', async () => {
      const user = userEvent.setup({ delay: null })
      server.use(investmentProductDeleteConflictHandler)
      renderDetail('iprod-selic', [], '?tab=holdings')
      await deleteSelicHolding(user)
      await screen.findByText('No holdings yet.')

      await chooseProductAction(user, 'Tesouro Selic 2029', 'Delete')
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
    const renderHoldings = (id = 'iprod-btc', accounts: Account[] = []) =>
      renderDetail(id, accounts, '?tab=holdings')

    async function addSecondHolding(user: ReturnType<typeof userEvent.setup>) {
      await user.click(screen.getByRole('button', { name: '+ Add holding' }))
      const dialog = within(await screen.findByRole('dialog', { name: 'Add holding' }))
      await selectOption(user, 'Account', 'Second Broker', dialog)
      await user.click(dialog.getByRole('button', { name: 'Add holding' }))
      return dialog
    }

    it('disables Add holding when every investment account already holds the product', async () => {
      renderHoldings()
      await holdingCard()

      expect(screen.getByRole('button', { name: '+ Add holding' })).toBeDisabled()
    })

    it('adds a holding in another investment account and shows its card', async () => {
      const user = userEvent.setup({ delay: null })
      renderHoldings('iprod-btc', [secondBroker])
      await holdingCard()

      await user.click(screen.getByRole('button', { name: '+ Add holding' }))
      const dialog = within(await screen.findByRole('dialog', { name: 'Add holding' }))
      // The submit button stays disabled until an account is picked.
      expect(dialog.getByRole('button', { name: 'Add holding' })).toBeDisabled()
      await selectOption(user, 'Account', 'Second Broker', dialog)
      await user.click(dialog.getByRole('button', { name: 'Add holding' }))

      expect(await findHoldingCard('Second Broker')).toBeDefined()
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    })

    it('makes a new holding the one whose snapshots show', async () => {
      const user = userEvent.setup({ delay: null })
      renderHoldings('iprod-btc', [secondBroker])
      await holdingCard()
      await addSecondHolding(user)
      await findHoldingCard('Second Broker')

      await user.click(screen.getByRole('tab', { name: 'Snapshots' }))

      expect(screen.getByRole('button', { name: 'Second Broker' })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
    })

    it('keeps the add dialog open and shows the error inside it when the holding is rejected', async () => {
      const user = userEvent.setup({ delay: null })
      server.use(investmentHoldingCreateConflictHandler)
      renderHoldings('iprod-btc', [secondBroker])
      await holdingCard()

      const dialog = await addSecondHolding(user)

      expect(
        await dialog.findByText(
          resolveErrorMessage('urn:my-finances:error:investment-holding-already-exists'),
        ),
      ).toBeInTheDocument()
      expect(screen.getByRole('dialog', { name: 'Add holding' })).toBeInTheDocument()
    })

    it('closes a holding after confirming and marks it Closed', async () => {
      const user = userEvent.setup({ delay: null })
      renderHoldings()
      const card = await holdingCard()
      expect(card.getByText('Open')).toBeInTheDocument()

      await chooseHoldingAction(user, 'Close')
      const confirm = within(await screen.findByRole('dialog'))
      expect(
        confirm.getByText(`Close this holding at ${seedInvestmentAccount.name}?`),
      ).toBeInTheDocument()
      expect(confirm.getByText('It leaves the snapshot sheet.')).toBeInTheDocument()
      await user.click(confirm.getByRole('button', { name: 'Close holding' }))

      expect(await (await holdingCard()).findByText('Closed')).toBeInTheDocument()
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      await openMenu(user, seedInvestmentAccount.name)
      expect(screen.getByRole('menuitem', { name: 'Close' })).toHaveAttribute(
        'aria-disabled',
        'true',
      )
    })

    it('shows the error inside the confirmation, which stays open, when the close is rejected', async () => {
      const user = userEvent.setup({ delay: null })
      server.use(investmentHoldingCloseConflictHandler)
      renderHoldings()
      await holdingCard()

      await chooseHoldingAction(user, 'Close')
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
    })

    it('Cancel after a rejected close leaves no old error in the next dialog or on the page', async () => {
      const user = userEvent.setup({ delay: null })
      server.use(investmentHoldingCloseConflictHandler)
      renderHoldings()
      await holdingCard()
      const message = resolveErrorMessage('urn:my-finances:error:investment-holding-already-closed')
      await chooseHoldingAction(user, 'Close')
      const closeDialog = await screen.findByRole('dialog')
      await user.click(within(closeDialog).getByRole('button', { name: 'Close holding' }))
      await within(closeDialog).findByText(message)

      await user.click(within(closeDialog).getByRole('button', { name: 'Cancel' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(screen.queryByText(message)).not.toBeInTheDocument()
      await chooseHoldingAction(user, 'Edit notes')
      const notes = await screen.findByRole('dialog', { name: 'Edit holding notes' })

      expect(within(notes).queryByRole('alert')).not.toBeInTheDocument()
      expect(screen.queryByText(message)).not.toBeInTheDocument()
    })

    it('offers no Delete for a holding with history', async () => {
      const user = userEvent.setup({ delay: null })
      renderHoldings()
      await holdingCard()

      await openMenu(user, seedInvestmentAccount.name)

      expect(screen.getByRole('menuitem', { name: 'Edit notes' })).toBeInTheDocument()
      expect(screen.queryByRole('menuitem', { name: 'Delete' })).not.toBeInTheDocument()
    })

    it('deletes a holding with no history after confirming', async () => {
      const user = userEvent.setup({ delay: null })
      renderHoldings('iprod-selic')
      await holdingCard()

      await deleteSelicHolding(user)

      expect(await screen.findByText('No holdings yet.')).toBeInTheDocument()
    })

    it('shows the error inside the confirmation, which stays open, when the delete is rejected', async () => {
      const user = userEvent.setup({ delay: null })
      server.use(investmentHoldingDeleteConflictHandler)
      renderHoldings('iprod-selic')
      await holdingCard()

      await deleteSelicHolding(user)

      const dialog = await screen.findByRole('dialog')
      expect(
        await within(dialog).findByText(
          resolveErrorMessage('urn:my-finances:error:investment-holding-has-history'),
        ),
      ).toBeInTheDocument()
      expect(screen.getAllByRole('alert')).toHaveLength(1)
    })

    it('edits a holding note and shows it on the card and when reopened', async () => {
      const user = userEvent.setup({ delay: null })
      renderHoldings()
      await holdingCard()

      await chooseHoldingAction(user, 'Edit notes')
      const dialog = within(await screen.findByRole('dialog', { name: 'Edit holding notes' }))
      await user.type(dialog.getByRole('textbox', { name: 'Additional notes' }), 'Long term')
      await user.click(dialog.getByRole('button', { name: 'Save' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(await screen.findByText('Notes: Long term')).toBeInTheDocument()

      await chooseHoldingAction(user, 'Edit notes')
      const reopened = within(await screen.findByRole('dialog', { name: 'Edit holding notes' }))
      expect(reopened.getByRole('textbox', { name: 'Additional notes' })).toHaveValue('Long term')
      await user.click(reopened.getByRole('button', { name: 'Cancel' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    })
  })
})
