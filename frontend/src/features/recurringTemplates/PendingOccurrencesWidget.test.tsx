import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { server } from '../../mocks/server'
import { seedGroceriesCategory } from '../../mocks/handlers/categories'
import { seedCheckingAccount } from '../../mocks/handlers/accounts'
import { seedDebitCardPaymentMethod, seedPaymentMethods } from '../../mocks/handlers/paymentMethods'
import {
  seedRecurringTemplates,
  seedRentPendingOccurrence,
} from '../../mocks/handlers/recurringTemplates'
import { renderWithRouter } from '../../test/utils/testUtils'
import { expectLoadStates } from '../../test/contracts/loadStates'
import { restoreViewport, setViewportWidth, VIEWPORT } from '../../test/utils/viewport'
import { PendingOccurrencesWidget } from './PendingOccurrencesWidget'
import { pickerInput, shownAs } from '../../test/utils/pickers'

const renderWidget = (variant?: 'block') =>
  renderWithRouter(<PendingOccurrencesWidget variant={variant} />)

async function findPending(description: string) {
  const list = await screen.findByRole('list', { name: 'Waiting to confirm' })
  await within(list).findByText(description)
  const items = within(list).getAllByRole('listitem')
  return within(items.find((item) => within(item).queryByText(description))!)
}

describe('PendingOccurrencesWidget', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 2, 10, 12))
  })
  afterEach(() => vi.useRealTimers())

  it('lists the pending occurrence with its due date, category, account and signed amount', async () => {
    renderWidget()

    const row = await findPending('Rent')
    expect(
      row.getByText(
        `Due Mar 05, 2026 · ${seedGroceriesCategory.name} · ${seedCheckingAccount.name}`,
      ),
    ).toBeInTheDocument()
    expect(row.getByText('− 1,500.00')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Waiting to confirm' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Recurring' })).toHaveAttribute('href', '/recurring')
  })

  it('lists occurrences due the same day by template description', async () => {
    const descriptions = ['Zoo', 'internet', 'Água']
    server.use(
      http.get('*/recurring-templates', () =>
        HttpResponse.json(
          descriptions.map((description) => ({
            ...seedRecurringTemplates[0],
            id: description,
            description,
          })),
        ),
      ),
      http.get('*/recurring-templates/pending', () =>
        HttpResponse.json(
          descriptions.map((templateId) => ({
            ...seedRentPendingOccurrence,
            id: `pending-${templateId}`,
            templateId,
          })),
        ),
      ),
    )
    renderWidget()

    const list = await screen.findByRole('list', { name: 'Waiting to confirm' })
    await within(list).findByText('Zoo')
    expect(
      within(list)
        .getAllByText(/^(Zoo|internet|Água)$/)
        .map((node) => node.textContent),
    ).toEqual(['Água', 'internet', 'Zoo'])
  })

  it('lists the occurrence due first at the top, whatever order the API returns', async () => {
    server.use(
      http.get('*/recurring-templates/pending', () =>
        HttpResponse.json([
          { ...seedRentPendingOccurrence, id: 'later', dueDate: '2026-03-05' },
          { ...seedRentPendingOccurrence, id: 'earlier', dueDate: '2026-02-05' },
        ]),
      ),
    )
    renderWidget()

    const list = await screen.findByRole('list', { name: 'Waiting to confirm' })
    await within(list).findAllByText('Rent')
    expect(
      within(list)
        .getAllByText(/^Due /)
        .map((line) => line.textContent?.split(' · ')[0]),
    ).toEqual(['Due Feb 05, 2026', 'Due Mar 05, 2026'])
  })

  it('writes the due date in full whatever today is', async () => {
    vi.setSystemTime(new Date(2027, 0, 10, 12))
    renderWidget()

    const row = await findPending('Rent')
    expect(row.getByText(/^Due Mar 05, 2026 ·/)).toBeInTheDocument()
  })

  it('shows the count and the date block as the Recurring page block, with no link', async () => {
    renderWidget('block')

    const row = await findPending('Rent')
    expect(row.getByText('Mar 05, 2026')).toBeInTheDocument()
    expect(
      row.getByText(`${seedGroceriesCategory.name} · ${seedCheckingAccount.name}`),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '1 occurrence waiting' })).toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('keeps the Recurring page block out of the way when nothing waits', async () => {
    server.use(http.get('/api/recurring-templates/pending', () => HttpResponse.json([])))
    renderWidget('block')

    await waitFor(() => expect(screen.queryByRole('region')).not.toBeInTheDocument())
  })

  it('confirms an occurrence with a payment method and removes it from the list', async () => {
    const user = userEvent.setup({ delay: null })
    renderWidget()
    const row = await findPending('Rent')

    await user.click(row.getByRole('button', { name: 'Confirm occurrence' }))
    await user.click(screen.getByRole('combobox', { name: 'Payment Method' }))
    await user.click(await screen.findByRole('option', { name: seedDebitCardPaymentMethod.name }))
    await user.click(screen.getByRole('button', { name: 'Confirm' }))

    expect(screen.queryByText('Rent')).not.toBeInTheDocument()
  })

  it('confirms an occurrence with an overridden amount', async () => {
    const user = userEvent.setup({ delay: null })
    renderWidget()
    const row = await findPending('Rent')

    await user.click(row.getByRole('button', { name: 'Confirm occurrence' }))
    const amountInput = screen.getByLabelText(/^Amount( \*)?$/)
    await user.clear(amountInput)
    await user.type(amountInput, '1650')
    await user.click(screen.getByRole('combobox', { name: 'Payment Method' }))
    await user.click(await screen.findByRole('option', { name: seedDebitCardPaymentMethod.name }))
    await user.click(screen.getByRole('button', { name: 'Confirm' }))

    expect(await screen.findByText('Nothing pending right now.')).toBeInTheDocument()
  })

  it('keeps a label and asterisk on a select that is already filled (#377)', async () => {
    const user = userEvent.setup({ delay: null })
    renderWidget()
    const row = await findPending('Rent')

    await user.click(row.getByRole('button', { name: 'Confirm occurrence' }))

    const dialog = within(await screen.findByRole('dialog'))
    // The account starts filled from the template, so a placeholder would never show.
    expect(dialog.getByText(/^Account/, { selector: '.MuiFormLabel-root' })).toHaveTextContent(
      /\*$/,
    )
    expect(
      dialog.getByText(/^Payment Method/, { selector: '.MuiFormLabel-root' }),
    ).toHaveTextContent(/\*$/)
  })

  it('dismisses an occurrence without creating a transaction', async () => {
    const user = userEvent.setup({ delay: null })
    renderWidget()
    const row = await findPending('Rent')

    await user.click(row.getByRole('button', { name: 'Dismiss occurrence' }))
    await user.click(screen.getByRole('button', { name: 'Dismiss' }))

    expect(await screen.findByText('Nothing pending right now.')).toBeInTheDocument()
  })

  describe('a failed dismissal', () => {
    async function failDismissal() {
      server.use(http.delete('/api/recurring-templates/pending/:id', () => HttpResponse.error()))
      const user = userEvent.setup({ delay: null })
      renderWidget()
      const row = await findPending('Rent')
      await user.click(row.getByRole('button', { name: 'Dismiss occurrence' }))
      const dialog = await screen.findByRole('dialog')
      await user.click(within(dialog).getByRole('button', { name: 'Dismiss' }))
      return { user, row, dialog }
    }

    it('shows the error inside the confirmation, which stays open', async () => {
      const { dialog } = await failDismissal()

      expect(await within(dialog).findByText('Network error')).toBeInTheDocument()
      expect(dialog).toBeInTheDocument()
      // The widget's own banner is hidden behind the dialog, so the message exists once.
      expect(screen.getAllByRole('alert')).toHaveLength(1)
    })

    it('leaves no old error after Cancel, in the widget or the next dialog', async () => {
      const { user, row, dialog } = await failDismissal()
      await within(dialog).findByText('Network error')

      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(screen.queryByText('Network error')).not.toBeInTheDocument()
      await user.click(row.getByRole('button', { name: 'Dismiss occurrence' }))

      expect(within(await screen.findByRole('dialog')).queryByRole('alert')).not.toBeInTheDocument()
    })
  })

  // Payment methods are a source the widget's own state composes but nothing else in this component
  // depends on, so delaying/failing that endpoint alone exercises this widget's load states.
  expectLoadStates({
    render: () => renderWidget(),
    url: '/api/payment-methods',
    successBody: seedPaymentMethods,
    loadedText: 'Rent',
  })
})

describe('PendingOccurrencesWidget on a phone', () => {
  beforeEach(() => setViewportWidth(VIEWPORT.mobile))
  afterEach(restoreViewport)

  it('Confirm opens a dialog prefilled from the occurrence', async () => {
    const user = userEvent.setup({ delay: null })
    renderWidget()
    const row = await findPending('Rent')

    await user.click(row.getByRole('button', { name: 'Confirm occurrence' }))

    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByLabelText(/^Amount( \*)?$/)).toHaveValue(
      seedRentPendingOccurrence.amount,
    )
    expect(pickerInput('Date', within(dialog))).toHaveValue(
      shownAs(seedRentPendingOccurrence.dueDate),
    )
  })
})
