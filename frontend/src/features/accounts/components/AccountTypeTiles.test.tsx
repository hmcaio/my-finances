import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { AccountType } from '../../../api/accounts/accounts'
import { AccountTypeTiles } from './AccountTypeTiles'

function Harness() {
  const [type, setType] = useState<AccountType>('CHECKING')
  return <AccountTypeTiles value={type} onChange={setType} />
}

const tiles = () => within(screen.getByRole('radiogroup', { name: 'Type' }))

describe('AccountTypeTiles', () => {
  it('shows the five types as a radio group, the chosen one checked', () => {
    render(<Harness />)

    expect(
      tiles()
        .getAllByRole('radio')
        .map((radio) => radio.closest('label')?.textContent),
    ).toEqual(['Checking', 'Savings', 'Cash', 'Credit card', 'Investment'])
    expect(tiles().getByRole('radio', { name: 'Checking' })).toBeChecked()
  })

  it('picks a type on click', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    await user.click(tiles().getByText('Credit card'))

    expect(tiles().getByRole('radio', { name: 'Credit card' })).toBeChecked()
  })

  it('moves the choice with the arrow keys, from the one tab stop', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    await user.tab()
    expect(tiles().getByRole('radio', { name: 'Checking' })).toHaveFocus()
    await user.keyboard('{ArrowRight}')
    expect(tiles().getByRole('radio', { name: 'Savings' })).toBeChecked()
    await user.keyboard('{ArrowLeft}{ArrowLeft}')

    expect(tiles().getByRole('radio', { name: 'Investment' })).toBeChecked()
  })
})
