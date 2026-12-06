import { describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MonthNavigator } from './MonthNavigator'
import { currentMonth, shiftMonth } from '../../utils/localDate'
import { renderWithQueryClient } from '../../test/utils/renderWithQueryClient'
import { pickerField, pickerInput, setPicker } from '../../test/utils/pickers'

describe('MonthNavigator', () => {
  it('shows the month in the picker', () => {
    renderWithQueryClient(<MonthNavigator value="2026-10" onChange={() => {}} />)

    expect(pickerInput('Month')).toHaveValue('October 2026')
  })

  it('steps to the previous and next month', async () => {
    const user = userEvent.setup({ delay: null })
    const onChange = vi.fn()
    renderWithQueryClient(<MonthNavigator value="2026-10" onChange={onChange} />)

    await user.click(screen.getByRole('button', { name: 'Previous month' }))
    await user.click(screen.getByRole('button', { name: 'Next month' }))

    expect(onChange).toHaveBeenNthCalledWith(1, '2026-09')
    expect(onChange).toHaveBeenNthCalledWith(2, '2026-11')
  })

  it('names the arrows after previousLabel and nextLabel when given', () => {
    renderWithQueryClient(
      <MonthNavigator
        value="2026-10"
        onChange={() => {}}
        previousLabel="Earlier"
        nextLabel="Later"
      />,
    )

    expect(screen.getByRole('button', { name: 'Earlier' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Later' })).toBeInTheDocument()
  })

  it('rolls the year over in both directions', async () => {
    const user = userEvent.setup({ delay: null })
    const onChange = vi.fn()
    const { rerender } = renderWithQueryClient(
      <MonthNavigator value="2026-01" onChange={onChange} />,
    )

    await user.click(screen.getByRole('button', { name: 'Previous month' }))
    rerender(<MonthNavigator value="2026-12" onChange={onChange} />)
    await user.click(screen.getByRole('button', { name: 'Next month' }))

    expect(onChange).toHaveBeenNthCalledWith(1, '2025-12')
    expect(onChange).toHaveBeenNthCalledWith(2, '2027-01')
  })

  it('emits the month chosen in the picker, a future one included', () => {
    const onChange = vi.fn()
    renderWithQueryClient(<MonthNavigator value="2026-10" onChange={onChange} />)

    setPicker('Month', '2031-02')

    expect(onChange).toHaveBeenCalledWith('2031-02')
  })

  it('ignores the empty value the picker emits while being cleared', () => {
    const onChange = vi.fn()
    renderWithQueryClient(<MonthNavigator value="2026-10" onChange={onChange} />)

    setPicker('Month', '')

    expect(onChange).not.toHaveBeenCalled()
  })

  it('shows its month again after being left half edited', async () => {
    const user = userEvent.setup({ delay: null })
    const onChange = vi.fn()
    renderWithQueryClient(<MonthNavigator value="2026-10" onChange={onChange} />)

    await user.click(within(pickerField('Month')).getByRole('spinbutton', { name: 'Year' }))
    await user.keyboard('{Backspace}')
    await user.click(document.body)

    expect(onChange).not.toHaveBeenCalled()
    expect(pickerInput('Month')).toHaveValue('October 2026')
  })

  it('stops at the current month when clamped', () => {
    const onChange = vi.fn()
    const { rerender } = renderWithQueryClient(
      <MonthNavigator value={currentMonth()} onChange={onChange} clampToCurrentMonth />,
    )

    expect(screen.getByRole('button', { name: 'Next month' })).toBeDisabled()
    setPicker('Month', '2999-01')
    expect(onChange).not.toHaveBeenCalledWith('2999-01')

    rerender(
      <MonthNavigator
        value={shiftMonth(currentMonth(), -1)}
        onChange={onChange}
        clampToCurrentMonth
      />,
    )
    expect(screen.getByRole('button', { name: 'Next month' })).toBeEnabled()
  })

  it('uses a custom label when given', () => {
    renderWithQueryClient(
      <MonthNavigator value="2026-10" label="Statement month" onChange={() => {}} />,
    )

    expect(pickerField('Statement month')).toBeInTheDocument()
  })
})
