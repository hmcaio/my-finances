import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MonthPicker } from './MonthPicker'
import { currentMonth, shiftMonth } from '../../utils/localDate'
import { renderWithQueryClient } from '../../test/utils/renderWithQueryClient'
import { pickerInput, setPicker, shownAs, typePicker } from '../../test/utils/pickers'

const nextMonth = () => shiftMonth(currentMonth(), 1)

function Held({ onChange }: { onChange: (month: string) => void }) {
  const [month, setMonth] = useState(currentMonth())
  return (
    <MonthPicker
      label="Month"
      value={month}
      onChange={(next) => {
        onChange(next)
        setMonth(next)
      }}
      clampToCurrentMonth
    />
  )
}

describe('MonthPicker', () => {
  it('renders the given label and value', () => {
    renderWithQueryClient(<MonthPicker label="Month" value="2026-03" onChange={() => {}} />)

    expect(pickerInput('Month')).toHaveValue('March 2026')
  })

  it('calls onChange with the selected value when unclamped', () => {
    const onChange = vi.fn()
    renderWithQueryClient(
      <MonthPicker label="Effective from" value={currentMonth()} onChange={onChange} />,
    )

    setPicker('Effective from', nextMonth())

    expect(onChange).toHaveBeenCalledWith(nextMonth())
  })

  it('takes a month typed as digits', async () => {
    const user = userEvent.setup({ delay: null })
    const onChange = vi.fn()
    renderWithQueryClient(<MonthPicker label="Month" value="" onChange={onChange} />)

    await typePicker(user, 'Month', '2025-11')

    expect(onChange).toHaveBeenLastCalledWith('2025-11')
    expect(pickerInput('Month')).toHaveValue('November 2025')
  })

  it('picks a month from the calendar', async () => {
    const user = userEvent.setup({ delay: null })
    const onChange = vi.fn()
    renderWithQueryClient(<MonthPicker label="Month" value="2025-11" onChange={onChange} />)

    await user.click(screen.getByRole('button', { name: /choose date/i }))
    await user.click(await screen.findByRole('radio', { name: 'February' }))

    expect(onChange).toHaveBeenLastCalledWith('2025-02')
  })

  it.each(['next month', 'past the picker range'])(
    'clamps a future month (%s) back to the current month when clampToCurrentMonth is set',
    (which) => {
      const onChange = vi.fn()
      renderWithQueryClient(<Held onChange={onChange} />)

      setPicker('Month', which === 'next month' ? nextMonth() : '2999-01')

      expect(onChange).toHaveBeenLastCalledWith(currentMonth())
      expect(pickerInput('Month')).toHaveValue(shownAs(currentMonth()))
    },
  )

  it('disables future months in the calendar when clamped', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(
      <MonthPicker label="Month" value="2025-11" onChange={() => {}} clampToCurrentMonth />,
    )

    expect(pickerInput('Month')).toHaveValue('November 2025')
    await user.click(screen.getByRole('button', { name: /choose date/i }))

    // A past year is open, so nothing is cut off there.
    expect(await screen.findByRole('radio', { name: 'December' })).toBeEnabled()
  })

  it('disables the months after the current one', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 2, 31, 23, 30))
    try {
      const user = userEvent.setup({ delay: null })
      renderWithQueryClient(
        <MonthPicker label="Month" value="2026-03" onChange={() => {}} clampToCurrentMonth />,
      )

      await user.click(screen.getByRole('button', { name: /choose date/i }))

      expect(await screen.findByRole('radio', { name: 'March' })).toBeEnabled()
      expect(screen.getByRole('radio', { name: 'April' })).toBeDisabled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('passes a past month through unchanged when clamped', () => {
    const onChange = vi.fn()
    renderWithQueryClient(
      <MonthPicker label="Month" value={currentMonth()} onChange={onChange} clampToCurrentMonth />,
    )

    setPicker('Month', '2020-01')

    expect(onChange).toHaveBeenCalledWith('2020-01')
  })
})
