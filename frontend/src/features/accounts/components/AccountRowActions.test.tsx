import { describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { seedAccounts } from '../../../mocks/handlers/accounts'
import { renderWithQueryClient } from '../../../test/utils/renderWithQueryClient'
import { AccountRowActions } from './AccountRowActions'

const open = seedAccounts.find((a) => !a.closed)!
const closed = seedAccounts.find((a) => a.closed)!

async function openMenu(account = open) {
  const user = userEvent.setup({ delay: null })
  const handlers = { onEdit: vi.fn(), onClose: vi.fn(), onDelete: vi.fn() }
  renderWithQueryClient(<AccountRowActions account={account} {...handlers} />)
  await user.click(screen.getByRole('button', { name: `Actions for ${account.name}` }))
  return { user, menu: within(screen.getByRole('menu')), ...handlers }
}

describe('AccountRowActions', () => {
  it.each([
    ['Edit', 'onEdit'],
    ['Close', 'onClose'],
    ['Delete', 'onDelete'],
  ] as const)('%s hands the account to %s and closes the menu', async (name, handler) => {
    const rendered = await openMenu()

    await rendered.user.click(rendered.menu.getByRole('menuitem', { name }))

    expect(rendered[handler]).toHaveBeenCalledWith(open)
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('offers Close only for an open account', async () => {
    const { menu } = await openMenu(closed)

    expect(menu.getByRole('menuitem', { name: 'Close' })).toHaveAttribute('aria-disabled', 'true')
    expect(menu.getByRole('menuitem', { name: 'Delete' })).not.toHaveAttribute('aria-disabled')
  })
})
