import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ConfirmDialog } from './ConfirmDialog'

describe('ConfirmDialog', () => {
  it('renders nothing visible when closed', () => {
    render(
      <ConfirmDialog
        open={false}
        title="Delete this thing?"
        body="This cannot be undone."
        confirmLabel="Delete"
        loading={false}
        error={null}
        onDismissError={() => {}}
        onConfirm={() => {}}
        onCancel={() => {}}
      />,
    )

    expect(screen.queryByText('Delete this thing?')).not.toBeInTheDocument()
  })

  it('renders title/body and calls the right handlers', async () => {
    const user = userEvent.setup({ delay: null })
    const onConfirm = vi.fn()
    const onCancel = vi.fn()
    render(
      <ConfirmDialog
        open
        title="Delete this thing?"
        body="This cannot be undone."
        confirmLabel="Delete"
        loading={false}
        error={null}
        onDismissError={() => {}}
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    )

    expect(screen.getByText('Delete this thing?')).toBeInTheDocument()
    expect(screen.getByText('This cannot be undone.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Delete' }))
    expect(onConfirm).toHaveBeenCalledOnce()

    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onCancel).toHaveBeenCalledOnce()
  })

  it('disables both buttons while loading', () => {
    render(
      <ConfirmDialog
        open
        title="Delete this thing?"
        body="This cannot be undone."
        confirmLabel="Delete"
        loading
        error={null}
        onDismissError={() => {}}
        onConfirm={() => {}}
        onCancel={() => {}}
      />,
    )

    expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()
  })

  it('shows the error inside the dialog and dismisses it through the alert', async () => {
    const user = userEvent.setup({ delay: null })
    const onDismissError = vi.fn()
    render(
      <ConfirmDialog
        open
        title="Delete this thing?"
        body="This cannot be undone."
        confirmLabel="Delete"
        loading={false}
        error="It is in use."
        onDismissError={onDismissError}
        onConfirm={() => {}}
        onCancel={() => {}}
      />,
    )

    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('alert')).toHaveTextContent('It is in use.')

    await user.click(within(dialog).getByRole('button', { name: 'Close' }))
    expect(onDismissError).toHaveBeenCalledOnce()
  })

  it('shows no alert without an error', () => {
    render(
      <ConfirmDialog
        open
        title="Delete this thing?"
        body="This cannot be undone."
        confirmLabel="Delete"
        loading={false}
        error={null}
        onDismissError={() => {}}
        onConfirm={() => {}}
        onCancel={() => {}}
      />,
    )

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('ignores Escape and a backdrop click while loading, and honours them otherwise', async () => {
    const user = userEvent.setup({ delay: null })
    const onCancel = vi.fn()
    const props = {
      open: true,
      title: 'Delete this thing?',
      body: 'This cannot be undone.',
      confirmLabel: 'Delete',
      error: null,
      onDismissError: () => {},
      onConfirm: () => {},
      onCancel,
    }
    const { rerender } = render(<ConfirmDialog {...props} loading />)

    await user.keyboard('{Escape}')
    await user.click(document.querySelector('.MuiBackdrop-root')!)
    expect(onCancel).not.toHaveBeenCalled()

    rerender(<ConfirmDialog {...props} loading={false} />)
    await user.keyboard('{Escape}')
    expect(onCancel).toHaveBeenCalledOnce()
  })
})
