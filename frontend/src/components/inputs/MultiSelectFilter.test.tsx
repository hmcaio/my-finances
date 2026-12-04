import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { MultiSelectFilter } from './MultiSelectFilter'

const OPTIONS = [
  { value: 'a', label: 'Checking' },
  { value: 'b', label: 'Savings' },
]

describe('MultiSelectFilter', () => {
  it('keeps the earlier pick when the value has not caught up yet (issue #325)', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    // `value` never updates, as when a URL-backed value lags behind the clicks.
    render(
      <MultiSelectFilter
        options={OPTIONS}
        value={[]}
        onChange={onChange}
        aria-label="Account filter"
        allLabel="All accounts"
        countLabel={(count) => `${count} accounts`}
      />,
    )

    await user.click(screen.getByRole('combobox', { name: 'Account filter' }))
    await user.click(screen.getByRole('option', { name: 'Checking' }))
    await user.click(screen.getByRole('option', { name: 'Savings' }))

    expect(onChange).toHaveBeenLastCalledWith(['a', 'b'])
  })
})
