import { describe, expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useSetBudgetCap } from '../../api/budgets/budgetsQueries'
import { renderWithQueryClient } from '../../test/utils/renderWithQueryClient'
import { server } from '../../mocks/server'
import { BudgetVsActualReport } from './BudgetVsActualReport'

describe('BudgetVsActualReport', () => {
  it('flags an over-cap category and names it, with no edit button unless asked', async () => {
    renderWithQueryClient(<BudgetVsActualReport month="2026-01" />)

    expect(await screen.findByText('Groceries')).toBeInTheDocument()
    expect(screen.getByText('Over budget')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('lists the lines by category name, whatever order the report returns', async () => {
    const names = ['Zoo', 'bills', 'Água']
    server.use(
      http.get('/api/categories', () =>
        HttpResponse.json(names.map((name) => ({ id: name, name, type: 'EXPENSE' }))),
      ),
      http.get('/api/budgets/report', () =>
        HttpResponse.json({
          lines: names.map((categoryId) => ({
            categoryId,
            cap: 10,
            actual: 1,
            remaining: 9,
            overBudget: false,
          })),
          totals: { cap: 30, actual: 3, remaining: 27 },
        }),
      ),
    )
    renderWithQueryClient(<BudgetVsActualReport month="2026-01" />)

    const items = await screen.findAllByRole('listitem')
    expect(items.map((item) => item.textContent?.match(/^(Zoo|bills|Água)/)?.[0])).toEqual([
      'Água',
      'bills',
      'Zoo',
    ])
  })

  it('asks for the given month and refetches after a budget cap is saved', async () => {
    const months: (string | null)[] = []
    server.use(
      http.get('/api/budgets/report', ({ request }) => {
        months.push(new URL(request.url).searchParams.get('month'))
        return HttpResponse.json({ lines: [], totals: { cap: 0, actual: 0, remaining: 0 } })
      }),
    )
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<WithCapEditor />)
    expect(await screen.findByText('No active budgets for this month.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Save cap' }))

    await waitFor(() => expect(months).toEqual(['2026-03', '2026-03']))
  })
})

/** The report next to something that changes a budget, as the budgets page and dashboard have. */
function WithCapEditor() {
  const setCap = useSetBudgetCap()
  return (
    <>
      <BudgetVsActualReport month="2026-03" />
      <button
        onClick={() => setCap.mutate({ id: 'budget-1', monthlyCap: 1, effectiveFrom: '2026-03' })}
      >
        Save cap
      </button>
    </>
  )
}
