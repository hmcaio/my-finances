import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { server } from '../../../mocks/server'
import { seedBitcoinSnapshots } from '../../../mocks/handlers/investmentSnapshots'
import { restoreViewport, setViewportWidth, VIEWPORT } from '../../../test/utils/viewport'
import { formatMoney } from '../../../i18n/format'
import { pickerInput, typePicker } from '../../../test/utils/pickers'
import { renderDetail } from './InvestmentProductDetailPage.testSupport'

describe('InvestmentProductDetailPage', () => {
  // jsdom has no viewport, which MUI treats as the tablet band: pin the desktop layout so the
  // trades table's record-only columns (hidden on tablet behind the row expander) are visible.
  beforeEach(() => setViewportWidth(VIEWPORT.desktop))
  afterEach(restoreViewport)

  it('records a snapshot and adds it to the history', async () => {
    const user = userEvent.setup({ delay: null })
    let sent: unknown = null
    server.use(
      http.post('/api/investment-holdings/:id/snapshots', async ({ request }) => {
        // Record the body, then fall through to the default (stateful) handler.
        sent = await request.clone().json()
      }),
    )
    renderDetail('iprod-btc', [], '?tab=snapshots')
    await screen.findByRole('heading', { name: 'Bitcoin' })
    // Grab the (still-visible-in-the-DOM) table before the dialog opens: role queries against it
    // would otherwise fail while the dialog hides the rest of the page from the accessibility tree.
    const history = screen.getByRole('table', { name: 'Snapshot history' })

    await user.click(screen.getByRole('button', { name: 'Add snapshot' }))
    const dialog = within(await screen.findByRole('dialog', { name: 'Record snapshot' }))
    await typePicker(user, /Snapshot date/, '2026-09-01', dialog)
    await user.type(dialog.getByRole('spinbutton', { name: 'Balance' }), '1234.5')
    await user.click(dialog.getByRole('button', { name: 'Record snapshot' }))

    expect(await within(history).findByText(formatMoney(1234.5, 'en'))).toBeInTheDocument()
    expect(sent).toEqual({ date: '2026-09-01', balance: 1234.5 })
    // The dialog closes on success, restoring the page to the accessibility tree.
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Record snapshot' })).not.toBeInTheDocument(),
    )
    // Newest first.
    expect(within(history).getAllByRole('row')[1]).toHaveTextContent('Sep 01, 2026')
  })

  it('focuses Balance, marks Date and Balance required and records on Enter (F040)', async () => {
    const user = userEvent.setup({ delay: null })
    renderDetail('iprod-btc', [], '?tab=snapshots')
    await screen.findByRole('heading', { name: 'Bitcoin' })
    const history = screen.getByRole('table', { name: 'Snapshot history' })

    await user.click(screen.getByRole('button', { name: 'Add snapshot' }))
    const dialog = within(await screen.findByRole('dialog', { name: 'Record snapshot' }))
    const balance = dialog.getByRole('spinbutton', { name: 'Balance' })
    expect(balance).toHaveFocus()
    expect(balance).toBeRequired()
    expect(pickerInput(/Snapshot date/, dialog)).toBeRequired()
    expect(dialog.getByText('Fields marked * are required')).toBeVisible()

    // Enter with an empty balance does nothing; the dialog stays open.
    await user.type(balance, '{Enter}')
    expect(screen.getByRole('dialog', { name: 'Record snapshot' })).toBeInTheDocument()
    await user.type(balance, '1234.5{Enter}')

    expect(await within(history).findByText(formatMoney(1234.5, 'en'))).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Record snapshot' })).not.toBeInTheDocument(),
    )
  })

  it('a same-day snapshot replaces the earlier row instead of adding one', async () => {
    const user = userEvent.setup({ delay: null })
    renderDetail('iprod-btc', [], '?tab=snapshots')
    await screen.findByRole('heading', { name: 'Bitcoin' })
    const history = screen.getByRole('table', { name: 'Snapshot history' })
    await within(history).findByText('800.00')

    await user.click(screen.getByRole('button', { name: 'Add snapshot' }))
    const dialog = within(await screen.findByRole('dialog', { name: 'Record snapshot' }))
    await typePicker(user, /Snapshot date/, seedBitcoinSnapshots[0].date, dialog)
    await user.type(dialog.getByRole('spinbutton', { name: 'Balance' }), '950')
    await user.click(dialog.getByRole('button', { name: 'Record snapshot' }))

    expect(await within(history).findByText('950.00')).toBeInTheDocument()
    expect(within(history).queryByText('900.00')).not.toBeInTheDocument()
    // The dialog closes on success, restoring the page to the accessibility tree.
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Record snapshot' })).not.toBeInTheDocument(),
    )
    expect(within(history).getAllByRole('row')).toHaveLength(3)
  })

  it('accepts a zero balance (a liquidated position) and rejects a negative one', async () => {
    const user = userEvent.setup({ delay: null })
    renderDetail('iprod-btc', [], '?tab=snapshots')
    await screen.findByRole('heading', { name: 'Bitcoin' })
    await user.click(screen.getByRole('button', { name: 'Add snapshot' }))
    const dialog = within(await screen.findByRole('dialog', { name: 'Record snapshot' }))
    const balance = dialog.getByRole('spinbutton', { name: 'Balance' })
    const button = dialog.getByRole('button', { name: 'Record snapshot' })

    expect(button).toBeDisabled()
    await user.type(balance, '0')
    expect(button).toBeEnabled()
    await user.clear(balance)
    await user.type(balance, '-1')
    expect(button).toBeDisabled()
  })
})

describe('InvestmentProductDetailPage actions', () => {
  beforeEach(() => setViewportWidth(VIEWPORT.desktop))
  afterEach(restoreViewport)

  describe('snapshot dialog', () => {
    it('closes without recording when cancelled', async () => {
      const user = userEvent.setup({ delay: null })
      renderDetail('iprod-btc', [], '?tab=snapshots')
      await screen.findByRole('heading', { name: 'Bitcoin' })

      await user.click(screen.getByRole('button', { name: 'Add snapshot' }))
      const dialog = within(await screen.findByRole('dialog', { name: 'Record snapshot' }))
      await user.click(dialog.getByRole('button', { name: 'Cancel' }))

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    })

    it('keeps the dialog open and shows the error inside it when recording fails', async () => {
      const user = userEvent.setup({ delay: null })
      server.use(
        http.post(
          '/api/investment-holdings/:id/snapshots',
          () => new HttpResponse(null, { status: 500 }),
        ),
      )
      renderDetail('iprod-btc', [], '?tab=snapshots')
      await screen.findByRole('heading', { name: 'Bitcoin' })

      await user.click(screen.getByRole('button', { name: 'Add snapshot' }))
      const dialog = within(await screen.findByRole('dialog', { name: 'Record snapshot' }))
      await user.type(dialog.getByRole('spinbutton', { name: 'Balance' }), '10')
      await user.click(dialog.getByRole('button', { name: 'Record snapshot' }))

      expect(await dialog.findByText(/Request failed with status 500/)).toBeInTheDocument()
      expect(screen.getByRole('dialog', { name: 'Record snapshot' })).toBeInTheDocument()
    })
  })
})
