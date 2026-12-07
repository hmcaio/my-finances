import { describe, expect, it } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { server } from '../../mocks/server'
import { budgetReportWithNoCapHandler } from '../../mocks/handlers/budgets'
import { renderWithQueryClient } from '../../test/utils/renderWithQueryClient'
import { BudgetsWidget } from './BudgetsWidget'

const findCard = () => screen.findByRole('region', { name: 'Budgets' })

describe('BudgetsWidget', () => {
  it('heads the card with what is budgeted and lists each line', async () => {
    server.use(budgetReportWithNoCapHandler)
    renderWithQueryClient(<BudgetsWidget />)

    const card = await findCard()
    expect(await within(card).findByText('500.00 budgeted')).toBeInTheDocument()
    expect(within(card).getByText('380.00 left')).toBeInTheDocument()
    expect(within(card).getByText('No cap yet')).toBeInTheDocument()
    expect(within(card).queryByRole('button')).not.toBeInTheDocument()
  })

  it('flags a line over its cap', async () => {
    renderWithQueryClient(<BudgetsWidget />)

    expect(await within(await findCard()).findByText('Over budget')).toBeInTheDocument()
  })

  it('names no budgeted amount when no line has a cap', async () => {
    server.use(
      http.get('/api/budgets/report', () =>
        HttpResponse.json({ lines: [], totals: { cap: 0, actual: 0, remaining: 0 } }),
      ),
    )
    renderWithQueryClient(<BudgetsWidget />)

    const card = await findCard()
    await waitFor(() =>
      expect(within(card).getByText('No active budgets for this month.')).toBeInTheDocument(),
    )
    expect(within(card).queryByText(/budgeted/)).not.toBeInTheDocument()
  })
})
