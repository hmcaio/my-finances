import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expectUpLink } from '../../test/contracts/upLink'
import { renderWithRouter } from '../../test/utils/testUtils'
import { DetailHeader, DetailMenu } from './DetailHeader'

const back = { to: '/goals', label: 'Goals' }

describe('DetailHeader', () => {
  it('shows the up link, the title as the h1, the subtitle and the chips', () => {
    renderWithRouter(
      <DetailHeader
        back={back}
        title="Car"
        subtitle="By November 2028"
        chips={<span>a chip</span>}
        status={<span>Open</span>}
      />,
    )

    expectUpLink('Goals', '/goals')
    expect(screen.getByRole('heading', { level: 1, name: 'Car' })).toBeInTheDocument()
    expect(screen.getByText('By November 2028')).toBeInTheDocument()
    expect(screen.getByText('a chip')).toBeInTheDocument()
    expect(screen.getByText('Open')).toBeInTheDocument()
  })

  it('keeps every action of the record in one menu', async () => {
    const user = userEvent.setup()
    const edit = vi.fn()
    const remove = vi.fn()
    renderWithRouter(
      <DetailHeader
        back={back}
        title="Car"
        actions={
          <DetailMenu
            label="Actions for Car"
            items={[
              { label: 'Edit', onClick: edit },
              { label: 'Delete', onClick: remove, disabled: true, danger: true },
            ]}
          />
        }
      />,
    )
    expect(screen.queryByRole('menuitem')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Actions for Car' }))

    expect(screen.getByRole('menuitem', { name: 'Delete' })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
    await user.click(screen.getByRole('menuitem', { name: 'Edit' }))
    expect(edit).toHaveBeenCalledTimes(1)
    expect(remove).not.toHaveBeenCalled()
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })
})
