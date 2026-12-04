import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Button, Dialog } from '@mui/material'
import type { DescriptionSuggestion } from '../../utils/descriptionSuggestions'
import { DescriptionAutocomplete } from './DescriptionAutocomplete'

interface Row {
  description: string
  category: string
}

const ROWS: Row[] = [
  { description: 'Bakery', category: 'Food' },
  { description: 'Bus ticket', category: 'Transport' },
  { description: 'Café', category: 'Food' },
]

interface HarnessProps {
  /** `null`: the suggestions query has no data (loading, or failed). */
  rows?: readonly Row[] | null
  onPick?: (suggestion: DescriptionSuggestion<Row>) => void
  onSubmit?: () => void
}

/** The field inside a form, owning the description as a page would. */
function Harness({ rows = ROWS, onPick = () => {}, onSubmit = () => {} }: HarnessProps) {
  const [value, setValue] = useState('')
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit()
      }}
    >
      <DescriptionAutocomplete
        label="Description"
        value={value}
        onChange={setValue}
        rows={rows ?? undefined}
        secondaryText={(row) => row.category}
        onPick={(suggestion) => {
          setValue(suggestion.description)
          onPick(suggestion)
        }}
        required
      />
      <Button type="submit">Add</Button>
    </form>
  )
}

const field = () => screen.getByRole('combobox', { name: 'Description' })
const setup = () => userEvent.setup({ delay: null })

describe('DescriptionAutocomplete', () => {
  it('opens no list on focus, then lists matches once a character is typed', async () => {
    const user = setup()
    render(<Harness />)

    await user.click(field())
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()

    await user.type(field(), 'b')

    const options = within(screen.getByRole('listbox')).getAllByRole('option')
    expect(options.map((o) => o.textContent)).toEqual(['BakeryFood', 'Bus ticketTransport'])
  })

  it('keeps typed text that matches nothing, with no list', async () => {
    const user = setup()
    const onPick = vi.fn()
    render(<Harness onPick={onPick} />)

    await user.type(field(), 'Gym membership')
    await user.tab()

    expect(field()).toHaveValue('Gym membership')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(onPick).not.toHaveBeenCalled()
  })

  it('picks a row with the mouse', async () => {
    const user = setup()
    const onPick = vi.fn()
    render(<Harness onPick={onPick} />)

    await user.type(field(), 'caf')
    await user.click(screen.getByRole('option', { name: /Café/ }))

    expect(onPick).toHaveBeenCalledWith({ description: 'Café', row: ROWS[2] })
    expect(field()).toHaveValue('Café')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('picks a row with the keyboard without submitting the form', async () => {
    const user = setup()
    const onPick = vi.fn()
    const onSubmit = vi.fn()
    render(<Harness onPick={onPick} onSubmit={onSubmit} />)

    await user.type(field(), 'bus{ArrowDown}{Enter}')

    expect(onPick).toHaveBeenCalledWith({ description: 'Bus ticket', row: ROWS[1] })
    expect(field()).toHaveValue('Bus ticket')
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('fills again when the same row is picked twice', async () => {
    const user = setup()
    const onPick = vi.fn()
    render(<Harness onPick={onPick} />)

    await user.type(field(), 'bak')
    await user.click(screen.getByRole('option', { name: /Bakery/ }))
    await user.clear(field())
    await user.type(field(), 'bak')
    await user.click(screen.getByRole('option', { name: /Bakery/ }))

    expect(onPick).toHaveBeenCalledTimes(2)
  })

  it('submits the form on Enter over typed text, filling nothing', async () => {
    const user = setup()
    const onPick = vi.fn()
    const onSubmit = vi.fn()
    render(<Harness onPick={onPick} onSubmit={onSubmit} />)

    await user.type(field(), 'Bakery{Enter}')

    expect(onSubmit).toHaveBeenCalledTimes(1)
    expect(onPick).not.toHaveBeenCalled()
    expect(field()).toHaveValue('Bakery')
  })

  it('caps the input at 150 characters', () => {
    render(<Harness />)

    expect(field()).toHaveAttribute('maxlength', '150')
    expect(field()).toBeRequired()
  })

  it('works as a plain field while the suggestions are missing (loading or failed)', async () => {
    const user = setup()
    render(<Harness rows={null} />)

    await user.type(field(), 'b')

    expect(field()).toHaveValue('b')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('closes only the list on Escape inside a dialog, then the dialog on a second Escape', async () => {
    const user = setup()
    const onClose = vi.fn()
    render(
      <Dialog open onClose={onClose}>
        <Harness />
      </Dialog>,
    )

    await user.type(field(), 'b')
    expect(screen.getByRole('listbox')).toBeInTheDocument()

    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument())
    expect(onClose).not.toHaveBeenCalled()

    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
