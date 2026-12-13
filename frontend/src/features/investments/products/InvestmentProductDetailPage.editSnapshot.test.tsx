import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { server } from '../../../mocks/server'
import { restoreViewport, setViewportWidth, VIEWPORT } from '../../../test/utils/viewport'
import { pickerField, typePicker } from '../../../test/utils/pickers'
import { renderDetail } from './InvestmentProductDetailPage.testSupport'

describe('InvestmentProductDetailPage', () => {
  // jsdom has no viewport, which MUI treats as the tablet band: pin the desktop layout so the
  // trades table's record-only columns (hidden on tablet behind the row expander) are visible.
  beforeEach(() => setViewportWidth(VIEWPORT.desktop))
  afterEach(restoreViewport)

  it('edits a snapshot date and balance in place', async () => {
    const user = userEvent.setup({ delay: null })
    let sent: unknown = null
    server.use(
      http.put('/api/investment-holdings/:id/snapshots/:snapshotId', async ({ request }) => {
        sent = await request.clone().json()
      }),
    )
    renderDetail('iprod-btc', [], '?tab=snapshots')
    await screen.findByRole('heading', { name: 'Bitcoin' })
    const history = screen.getByRole('table', { name: 'Snapshot history' })
    await within(history).findByText('800.00')

    const row = within(history).getByText('Jul 31, 2026').closest('tr')!
    await user.click(within(row).getByRole('button', { name: 'Edit snapshot' }))
    await typePicker(user, 'Edit snapshot date', '2026-07-30', within(row))
    const balance = within(row).getByLabelText('Edit snapshot balance')
    await user.clear(balance)
    await user.type(balance, '810')
    await user.click(within(row).getByRole('button', { name: 'Save snapshot' }))

    expect(await within(history).findByText('810.00')).toBeInTheDocument()
    expect(within(history).getByText('Jul 30, 2026')).toBeInTheDocument()
    expect(within(history).queryByText('Jul 31, 2026')).not.toBeInTheDocument()
    expect(sent).toEqual({ date: '2026-07-30', balance: 810 })
    expect(
      within(history).queryByRole('group', { name: 'Edit snapshot date' }),
    ).not.toBeInTheDocument()
  })

  it('cancelling an edit leaves the row unchanged', async () => {
    const user = userEvent.setup({ delay: null })
    renderDetail('iprod-btc', [], '?tab=snapshots')
    await screen.findByRole('heading', { name: 'Bitcoin' })
    const history = screen.getByRole('table', { name: 'Snapshot history' })
    const row = (await within(history).findByText('Jul 31, 2026')).closest('tr')!

    await user.click(within(row).getByRole('button', { name: 'Edit snapshot' }))
    await user.click(within(row).getByRole('button', { name: 'Cancel' }))

    expect(within(history).getByText('800.00')).toBeInTheDocument()
    expect(
      within(history).queryByRole('group', { name: 'Edit snapshot date' }),
    ).not.toBeInTheDocument()
  })

  it('shows the conflict message when an edit is refused with 409 and keeps the row editable', async () => {
    const user = userEvent.setup({ delay: null })
    server.use(
      http.put('/api/investment-holdings/:id/snapshots/:snapshotId', () =>
        HttpResponse.json(
          { type: 'urn:my-finances:error:investment-snapshot-date-taken' },
          { status: 409 },
        ),
      ),
    )
    renderDetail('iprod-btc', [], '?tab=snapshots')
    await screen.findByRole('heading', { name: 'Bitcoin' })
    const history = screen.getByRole('table', { name: 'Snapshot history' })
    const row = (await within(history).findByText('Jul 31, 2026')).closest('tr')!

    await user.click(within(row).getByRole('button', { name: 'Edit snapshot' }))
    await user.click(within(row).getByRole('button', { name: 'Save snapshot' }))

    expect(await screen.findByText(/another snapshot already has that date/)).toBeInTheDocument()
    expect(pickerField('Edit snapshot date', within(row))).toBeInTheDocument()
  })

  it('shows "Snapshot not found." when an edit hits a snapshot that no longer exists (404)', async () => {
    const user = userEvent.setup({ delay: null })
    server.use(
      http.put('/api/investment-holdings/:id/snapshots/:snapshotId', () =>
        HttpResponse.json({ type: 'urn:my-finances:error:not-found' }, { status: 404 }),
      ),
    )
    renderDetail('iprod-btc', [], '?tab=snapshots')
    await screen.findByRole('heading', { name: 'Bitcoin' })
    const history = screen.getByRole('table', { name: 'Snapshot history' })
    const row = (await within(history).findByText('Jul 31, 2026')).closest('tr')!

    await user.click(within(row).getByRole('button', { name: 'Edit snapshot' }))
    await user.click(within(row).getByRole('button', { name: 'Save snapshot' }))

    expect(await screen.findByText('Snapshot not found.')).toBeInTheDocument()
    expect(pickerField('Edit snapshot date', within(row))).toBeInTheDocument()
  })

  it('shows "Snapshot not found." inside the confirmation, which stays open, when a delete hits a missing snapshot (404)', async () => {
    const user = userEvent.setup({ delay: null })
    server.use(
      http.delete('/api/investment-holdings/:id/snapshots/:snapshotId', () =>
        HttpResponse.json({ type: 'urn:my-finances:error:not-found' }, { status: 404 }),
      ),
    )
    renderDetail('iprod-btc', [], '?tab=snapshots')
    await screen.findByRole('heading', { name: 'Bitcoin' })
    const history = screen.getByRole('table', { name: 'Snapshot history' })
    const row = (await within(history).findByText('Aug 05, 2026')).closest('tr')!

    await user.click(within(row).getByRole('button', { name: 'Delete snapshot' }))
    const dialog = await screen.findByRole('dialog', { name: 'Delete snapshot?' })
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }))

    expect(await within(dialog).findByText('Snapshot not found.')).toBeInTheDocument()
    expect(dialog).toBeInTheDocument()
    expect(screen.getAllByRole('alert')).toHaveLength(1)
  })

  it('Cancel after a refused snapshot delete leaves no old error in the next dialog', async () => {
    const user = userEvent.setup({ delay: null })
    server.use(
      http.delete('/api/investment-holdings/:id/snapshots/:snapshotId', () =>
        HttpResponse.json({ type: 'urn:my-finances:error:not-found' }, { status: 404 }),
      ),
    )
    renderDetail('iprod-btc', [], '?tab=snapshots')
    await screen.findByRole('heading', { name: 'Bitcoin' })
    const history = screen.getByRole('table', { name: 'Snapshot history' })
    const row = (await within(history).findByText('Aug 05, 2026')).closest('tr')!
    await user.click(within(row).getByRole('button', { name: 'Delete snapshot' }))
    const dialog = await screen.findByRole('dialog', { name: 'Delete snapshot?' })
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }))
    await within(dialog).findByText('Snapshot not found.')

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await user.click(screen.getByRole('button', { name: 'Add snapshot' }))
    const record = await screen.findByRole('dialog')

    expect(within(record).queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByText('Snapshot not found.')).not.toBeInTheDocument()
  })

  it('deletes a snapshot after confirming and moves the current value back', async () => {
    const user = userEvent.setup({ delay: null })
    renderDetail('iprod-btc', [], '?tab=snapshots')
    await screen.findByRole('heading', { name: 'Bitcoin' })
    const history = screen.getByRole('table', { name: 'Snapshot history' })
    const row = (await within(history).findByText('Aug 05, 2026')).closest('tr')!

    await user.click(within(row).getByRole('button', { name: 'Delete snapshot' }))
    const dialog = await screen.findByRole('dialog', { name: 'Delete snapshot?' })
    expect(within(dialog).getByText(/^Delete the Aug 05, 2026 snapshot\?/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }))

    await waitFor(() => expect(within(history).queryByText('Aug 05, 2026')).not.toBeInTheDocument())
    expect(within(history).getByText('Jul 31, 2026')).toBeInTheDocument()
    expect(await screen.findByText('Latest snapshot Jul 31, 2026')).toBeInTheDocument()
  })

  it('does not delete when the confirmation is cancelled', async () => {
    const user = userEvent.setup({ delay: null })
    renderDetail('iprod-btc', [], '?tab=snapshots')
    await screen.findByRole('heading', { name: 'Bitcoin' })
    const history = screen.getByRole('table', { name: 'Snapshot history' })
    const row = (await within(history).findByText('Aug 05, 2026')).closest('tr')!

    await user.click(within(row).getByRole('button', { name: 'Delete snapshot' }))
    const dialog = await screen.findByRole('dialog', { name: 'Delete snapshot?' })
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(within(history).getByText('Aug 05, 2026')).toBeInTheDocument()
  })

  it('shows the conflict message when a delete is refused with 409', async () => {
    const user = userEvent.setup({ delay: null })
    server.use(
      http.delete('/api/investment-holdings/:id/snapshots/:snapshotId', () =>
        HttpResponse.json(
          { type: 'urn:my-finances:error:investment-snapshot-closed-holding' },
          { status: 409 },
        ),
      ),
    )
    renderDetail('iprod-btc', [], '?tab=snapshots')
    await screen.findByRole('heading', { name: 'Bitcoin' })
    const history = screen.getByRole('table', { name: 'Snapshot history' })
    const row = (await within(history).findByText('Aug 05, 2026')).closest('tr')!

    await user.click(within(row).getByRole('button', { name: 'Delete snapshot' }))
    const dialog = await screen.findByRole('dialog', { name: 'Delete snapshot?' })
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }))

    expect(
      await within(dialog).findByText(/latest snapshot would no longer be zero/),
    ).toBeInTheDocument()
    expect(within(history).getByText('Aug 05, 2026')).toBeInTheDocument()
  })
})
