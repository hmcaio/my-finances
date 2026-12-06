import { useState, type FormEvent } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithQueryClient } from '../../test/utils/renderWithQueryClient'
import { pickerField, pickerInput, setPicker, shownAs, typePicker } from '../../test/utils/pickers'
import { DateField } from './DateField'

/** A parent that holds the string, as every call site does. */
function Harness({
  initial = '',
  onChange = () => {},
  accepts = () => true,
}: {
  initial?: string
  onChange?: (value: string) => void
  /** Return false to ignore a change, as `MonthNavigator` does for `''`. */
  accepts?: (value: string) => boolean
}) {
  const [value, setValue] = useState(initial)
  return (
    <>
      <DateField
        label="Date"
        clearable
        value={value}
        onChange={(next) => {
          onChange(next)
          if (accepts(next)) setValue(next)
        }}
      />
      <output>{value}</output>
      <button onClick={() => setValue('2027-01-02')}>set</button>
    </>
  )
}

const held = () => screen.getByRole('status').textContent

describe('DateField', () => {
  afterEach(() => vi.unstubAllEnvs())

  // Both sides of UTC, up to the extremes: a `Date` must never move the calendar day.
  it.each(['America/Sao_Paulo', 'Pacific/Kiritimati', 'Pacific/Pago_Pago', 'UTC'])(
    'shows and returns the same calendar date in %s',
    async (zone) => {
      vi.stubEnv('TZ', zone)
      const user = userEvent.setup({ delay: null })
      const onChange = vi.fn()
      renderWithQueryClient(<Harness initial="2026-01-01" onChange={onChange} />)

      expect(pickerInput('Date')).toHaveValue('01/01/2026')
      await typePicker(user, 'Date', '2026-12-31')

      expect(onChange).toHaveBeenLastCalledWith('2026-12-31')
      expect(pickerInput('Date')).toHaveValue('12/31/2026')
    },
  )

  it('emits nothing but an empty value while the date is half typed', async () => {
    const user = userEvent.setup({ delay: null })
    const onChange = vi.fn()
    renderWithQueryClient(<Harness onChange={onChange} />)

    await typePicker(user, 'Date', '2026-03-16')

    // Month and day alone are not a date, and neither are the years 2, 20 and 202.
    expect(onChange.mock.calls.map(([value]) => value).filter(Boolean)).toEqual(['2026-03-16'])
    expect(held()).toBe('2026-03-16')
  })

  it('keeps a half typed date on screen while the parent holds an empty value', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<Harness initial="2026-03-16" />)

    await user.click(within(pickerField('Date')).getByRole('spinbutton', { name: 'Day' }))
    await user.keyboard('{Backspace}')

    expect(held()).toBe('')
    expect(pickerField('Date')).toHaveTextContent('03/DD/2026')
  })

  it('goes back to the held value on leaving the field when the parent ignored the change', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<Harness initial="2026-03-16" accepts={(value) => value !== ''} />)

    await user.click(within(pickerField('Date')).getByRole('spinbutton', { name: 'Day' }))
    await user.keyboard('{Backspace}')
    expect(pickerField('Date')).toHaveTextContent('03/DD/2026')

    await user.click(screen.getByRole('status'))

    expect(pickerInput('Date')).toHaveValue('03/16/2026')
  })

  it('emits an empty value for a day the month does not have', () => {
    const onChange = vi.fn()
    renderWithQueryClient(<Harness initial="2026-03-16" onChange={onChange} />)

    setPicker('Date', '2026-02-30')

    expect(onChange).toHaveBeenLastCalledWith('')
  })

  it.each(['1899-12-31', '2100-01-01'])('does not emit %s, which the field rejects', (date) => {
    const onChange = vi.fn()
    renderWithQueryClient(<Harness initial="2026-03-16" onChange={onChange} />)

    setPicker('Date', date)

    expect(onChange).toHaveBeenLastCalledWith('')
    expect(pickerInput('Date')).toHaveValue(shownAs(date))
    expect(pickerField('Date')).toHaveAttribute('aria-invalid', 'true')
  })

  it('clears with the clear button', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<Harness initial="2026-03-16" />)

    await user.click(screen.getByTitle('Clear'))

    expect(held()).toBe('')
    expect(pickerField('Date')).toHaveTextContent('MM/DD/YYYY')
  })

  it('picks a day from the calendar', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<Harness initial="2026-03-16" />)

    await user.click(screen.getByRole('button', { name: /choose date/i }))
    await user.click(await screen.findByRole('gridcell', { name: '20' }))

    expect(held()).toBe('2026-03-20')
  })

  it('follows a value set from outside', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<Harness initial="2026-03-16" />)

    await user.click(screen.getByRole('button', { name: 'set' }))

    expect(pickerInput('Date')).toHaveValue('01/02/2027')
  })

  it('marks a required field in its label and on its input', () => {
    renderWithQueryClient(<DateField label="Date" required value="" onChange={() => {}} />)

    expect(pickerInput('Date')).toBeRequired()
    expect(pickerField('Date').closest('.MuiFormControl-root')).toHaveTextContent('Date *')
    // The parts a screen reader lands on, as with a native required date input.
    for (const part of within(pickerField('Date')).getAllByRole('spinbutton')) {
      expect(part).toHaveAttribute('aria-required', 'true')
    }
  })

  it('names a field without a visible label', () => {
    renderWithQueryClient(
      <DateField aria-label="Edit snapshot date" value="2026-03-16" onChange={() => {}} />,
    )

    expect(pickerInput('Edit snapshot date')).toHaveValue('03/16/2026')
  })

  it('submits its form on Enter', async () => {
    const user = userEvent.setup({ delay: null })
    const onSubmit = vi.fn((event: FormEvent) => event.preventDefault())
    renderWithQueryClient(
      <form noValidate onSubmit={onSubmit}>
        <DateField label="Date" value="2026-03-16" onChange={() => {}} />
        <button type="submit">save</button>
      </form>,
    )

    await user.click(within(pickerField('Date')).getAllByRole('spinbutton')[0])
    await user.keyboard('{Enter}')

    expect(onSubmit).toHaveBeenCalledTimes(1)
  })

  it('is one Tab stop: the arrows move between its parts', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<DateField label="Date" value="2026-03-16" onChange={() => {}} />)
    const [month, day] = within(pickerField('Date')).getAllByRole('spinbutton')

    await user.click(month)
    await user.keyboard('{ArrowRight}')
    expect(day).toHaveFocus()
    await user.tab()

    expect(screen.getByRole('button', { name: /choose date/i })).toHaveFocus()
  })
})
