import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { PageHeader } from './PageHeader'

function renderHeader(props: { sx?: object } = {}) {
  render(
    <PageHeader title="Accounts" {...props}>
      <button>Add</button>
    </PageHeader>,
  )
  return screen.getByRole('heading', { level: 1, name: 'Accounts' }).parentElement as HTMLElement
}

describe('PageHeader', () => {
  it('renders the title as the page h1 in the h4 style, with the actions beside it', () => {
    const row = renderHeader()

    const heading = screen.getByRole('heading', { level: 1, name: 'Accounts' })
    expect(heading).toHaveClass('MuiTypography-h4')
    expect(row).toContainElement(screen.getByRole('button', { name: 'Add' }))
  })

  it('lays the title and actions out as a centred, space-between row with a 16px gap and 24px below', () => {
    const row = renderHeader()

    expect(row.tagName).toBe('DIV')
    expect(row).toHaveStyle({
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: '16px',
      marginBottom: '24px',
    })
  })

  it('wraps by default so an action never squeezes the title on a phone (F040)', () => {
    expect(renderHeader()).toHaveStyle({ flexWrap: 'wrap' })
  })

  it('merges a per-site sx after the base', () => {
    const row = renderHeader({ sx: { flexWrap: 'nowrap', gap: 1 } })

    expect(row).toHaveStyle({
      display: 'flex',
      justifyContent: 'space-between',
      flexWrap: 'nowrap',
      gap: '8px',
    })
  })

  it('renders one up link above the title and keeps the title row as it was (issue #391)', () => {
    render(
      <MemoryRouter>
        <PageHeader title="Itau" back={{ to: '/accounts', label: 'Accounts' }} status={<i>Open</i>}>
          <button>Edit</button>
        </PageHeader>
      </MemoryRouter>,
    )

    const link = screen.getByRole('link', { name: 'Back to Accounts' })
    const heading = screen.getByRole('heading', { level: 1, name: 'Itau' })
    expect(link).toHaveAttribute('href', '/accounts')
    expect(link).toHaveTextContent('Accounts')
    expect(link.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // The status sits beside the title, outside the h1 so the heading's name stays the title.
    expect(heading).not.toContainElement(screen.getByText('Open'))
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument()
  })

  it('has no up link without `back`', () => {
    renderHeader()

    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('renders without actions', () => {
    render(<PageHeader title="Only a title" />)

    expect(screen.getByRole('heading', { level: 1, name: 'Only a title' })).toBeInTheDocument()
  })
})
