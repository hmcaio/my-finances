import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DialogContent, DialogTitle } from '@mui/material'
import { restoreViewport, setViewportWidth } from '../../test/utils/viewport'
import { DialogHeader, FormGrid, ResponsiveDialog } from './ResponsiveDialog'

function renderDialog() {
  render(
    <ResponsiveDialog open onClose={() => {}}>
      <DialogTitle>Add thing</DialogTitle>
      <DialogContent>
        <FormGrid>
          <input aria-label="one" />
          <input aria-label="two" />
        </FormGrid>
      </DialogContent>
    </ResponsiveDialog>,
  )
}

describe('ResponsiveDialog', () => {
  afterEach(restoreViewport)

  it('is full-screen below sm', () => {
    setViewportWidth(390)
    renderDialog()

    expect(screen.getByRole('dialog')).toHaveClass('MuiDialog-paperFullScreen')
  })

  it.each([600, 768, 1280])('is a floating dialog at %ipx', (width) => {
    setViewportWidth(width)
    renderDialog()

    expect(screen.getByRole('dialog')).not.toHaveClass('MuiDialog-paperFullScreen')
  })

  it('renders the form grid children (column layout is asserted in Playwright, jsdom cannot)', () => {
    setViewportWidth(390)
    renderDialog()

    expect(screen.getByLabelText('one').parentElement).toHaveStyle({ display: 'grid' })
  })
})

describe('DialogHeader', () => {
  function renderHeader(busy = false) {
    const onClose = vi.fn()
    render(
      <ResponsiveDialog open onClose={onClose}>
        <DialogHeader title="Add thing" onClose={onClose} busy={busy} />
      </ResponsiveDialog>,
    )
    return onClose
  }

  it('names the dialog and closes through its ✕ button', async () => {
    const user = userEvent.setup({ delay: null })
    const onClose = renderHeader()

    expect(screen.getByRole('dialog', { name: 'Add thing' })).toBeInTheDocument()
    const close = screen.getByRole('button', { name: 'Close' })
    expect(close).toHaveAttribute('type', 'button')
    await user.click(close)
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('disables the ✕ button while a save is in flight', () => {
    renderHeader(true)

    expect(screen.getByRole('button', { name: 'Close' })).toBeDisabled()
  })
})
