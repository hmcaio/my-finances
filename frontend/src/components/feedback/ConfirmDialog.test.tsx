import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { restoreViewport, setViewportWidth } from '../../test/utils/viewport'
import { ConfirmDialog } from './ConfirmDialog'

function renderConfirm(props: Partial<React.ComponentProps<typeof ConfirmDialog>> = {}) {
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
      onConfirm={() => {}}
      onCancel={onCancel}
      {...props}
    />,
  )
  return { onCancel }
}

describe('ConfirmDialog', () => {
  afterEach(restoreViewport)

  it('shows the consequence under the body, as part of what describes the dialog', () => {
    renderConfirm({ consequence: 'Past net worth will change.' })

    const body = screen.getByText('This cannot be undone.')
    const consequence = screen.getByText('Past net worth will change.')
    expect(body.compareDocumentPosition(consequence)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(screen.getByRole('dialog')).toHaveAccessibleDescription(
      /This cannot be undone.*Past net worth will change\./,
    )
  })

  it.each([
    [true, 'MuiButton-contained'],
    [false, 'MuiButton-text'],
  ])('fills the confirm button only when danger is %s', (danger, className) => {
    renderConfirm({ danger })

    const confirm = screen.getByRole('button', { name: 'Delete' })
    expect(confirm).toHaveClass(className, 'MuiButton-colorError')
  })

  it.each([390, 1280])('stays a floating card at %ipx', (width) => {
    setViewportWidth(width)
    renderConfirm()

    expect(screen.getByRole('dialog')).not.toHaveClass('MuiDialog-paperFullScreen')
  })

  it('offers a ✕ from sm, which cancels', async () => {
    const user = userEvent.setup({ delay: null })
    setViewportWidth(1280)
    const { onCancel } = renderConfirm()
    await user.click(screen.getByRole('button', { name: 'Close' }))
    expect(onCancel).toHaveBeenCalledOnce()
  })

  it('has no ✕ on a phone', () => {
    setViewportWidth(390)
    renderConfirm()

    expect(screen.queryByRole('button', { name: 'Close' })).not.toBeInTheDocument()
  })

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

    await user.click(
      within(within(dialog).getByRole('alert')).getByRole('button', { name: 'Close' }),
    )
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
