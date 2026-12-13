import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { server } from '../../mocks/server'
import { seedMonthlySpend } from '../../mocks/handlers/transactions'
import { seedDebitCardPaymentMethod } from '../../mocks/handlers/paymentMethods'
import { goalsStore } from '../../mocks/handlers/goals'
import { useGoalDashboard } from '../../api/goals/goalsQueries'
import { emittedCss, emotionClass } from '../../test/utils/emittedCss'
import { DashboardPage } from './DashboardPage'
import { renderWithQueryClient } from '../../test/utils/renderWithQueryClient'

function renderDashboard(extra?: ReactNode) {
  return renderWithQueryClient(
    <MemoryRouter>
      <DashboardPage />
      {extra}
    </MemoryRouter>,
  )
}

/** Shares the goals widget's query, so it shows its text in the same render the widget gets the
 * data: a positive signal to wait for before asserting the widget is absent. */
function GoalDashboardLoaded() {
  return useGoalDashboard().data ? <p>goal dashboard loaded</p> : null
}

async function findPending(description: string) {
  const list = await screen.findByRole('list', { name: 'Waiting to confirm' })
  const text = await within(list).findByText(description)
  return within(text.closest('li')!)
}

describe('DashboardPage', () => {
  it('renders every widget with data from its owning feature', async () => {
    renderDashboard()

    expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()

    expect(screen.getByRole('region', { name: 'Key figures' })).toBeInTheDocument()

    const spend = screen.getByRole('region', { name: 'Spend by category' })
    await waitFor(() => expect(spend).toHaveTextContent('Total 42.50'))

    const budgets = screen.getByRole('region', { name: 'Budgets' })
    expect(await within(budgets).findByText('Over budget')).toBeInTheDocument()

    const accounts = screen.getByRole('region', { name: 'Accounts' })
    expect(await within(accounts).findByRole('link', { name: 'Itau Checking' })).toBeInTheDocument()

    const netWorth = screen.getByRole('region', { name: 'Net worth' })
    expect(
      await within(netWorth).findByRole('img', { name: 'Net worth by month' }),
    ).toBeInTheDocument()

    const allocation = screen.getByRole('region', { name: 'Investment allocation' })
    expect(await within(allocation).findByRole('img')).toBeInTheDocument()

    const goals = await screen.findByRole('region', { name: 'Goals' })
    expect(await within(goals).findByRole('link', { name: 'Car' })).toBeInTheDocument()

    expect(screen.getByRole('heading', { name: 'Waiting to confirm' })).toBeInTheDocument()
    expect(await findPending('Rent')).toBeDefined()
  })

  it('refreshes the transaction-dependent widgets after confirming a pending occurrence', async () => {
    const user = userEvent.setup({ delay: null })
    let spendRequests = 0
    server.use(
      http.get('/api/transactions/spend-by-category', () => {
        spendRequests += 1
        return HttpResponse.json(
          spendRequests === 1
            ? { lines: [{ categoryId: 'cat-1', total: 42.5 }], total: 42.5 }
            : { lines: [{ categoryId: 'cat-1', total: 1692.5 }], total: 1692.5 },
        )
      }),
    )
    renderDashboard()
    const spend = screen.getByRole('region', { name: 'Spend by category' })
    await waitFor(() => expect(spend).toHaveTextContent('Total 42.50'))

    const row = await findPending('Rent')
    await user.click(row.getByRole('button', { name: 'Confirm occurrence' }))
    await user.click(screen.getByRole('combobox', { name: 'Payment Method' }))
    await user.click(await screen.findByRole('option', { name: seedDebitCardPaymentMethod.name }))
    await user.click(screen.getByRole('button', { name: 'Confirm' }))

    await waitFor(() => expect(spend).toHaveTextContent('Total 1,692.50'))
    expect(screen.getByText('Nothing pending right now.')).toBeInTheDocument()
  })

  it('removes a dismissed occurrence without refetching the other widgets', async () => {
    const user = userEvent.setup({ delay: null })
    let spendRequests = 0
    server.use(
      http.get('/api/transactions/spend-by-category', () => {
        spendRequests += 1
        return HttpResponse.json(seedMonthlySpend)
      }),
    )
    renderDashboard()
    const row = await findPending('Rent')

    await user.click(row.getByRole('button', { name: 'Dismiss occurrence' }))
    await user.click(screen.getByRole('button', { name: 'Dismiss' }))

    expect(await screen.findByText('Nothing pending right now.')).toBeInTheDocument()
    expect(spendRequests).toBe(1)
  })

  describe('layout (F045)', () => {
    const grid = () => screen.getByRole('group', { name: 'Overview' })
    const css = () => emittedCss().replace(/\s+/g, '')
    const names = (elements: Element[]) =>
      elements.map((element) => element.querySelector('h2')?.textContent)

    it('orders the tiles, the five widgets, goals and the waiting occurrences', async () => {
      renderDashboard()
      const goals = await screen.findByRole('region', { name: 'Goals' })

      expect(names(Array.from(grid().children))).toEqual([
        'Net worth',
        'Accounts',
        'Spend by category',
        'Budgets',
        'Investment allocation',
      ])
      const tiles = screen.getByRole('region', { name: 'Key figures' })
      const waiting = screen.getByRole('region', { name: 'Waiting to confirm' })
      for (const [before, after] of [
        [tiles, grid()],
        [grid(), goals],
        [goals, waiting],
      ]) {
        expect(before.compareDocumentPosition(after)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
      }
    })

    it('spans net worth two of the three columns at lg', async () => {
      renderDashboard()

      const netWorth = await screen.findByRole('region', { name: 'Net worth' })
      expect(css()).toContain(
        `@media(min-width:1200px){.${emotionClass(netWorth)}{grid-column:span2;}}`,
      )
    })

    it('leaves nothing in the place of the goals card while no goal is flagged', async () => {
      goalsStore.replace('goal-car', (g) => ({ ...g, showOnDashboard: false }))
      goalsStore.replace('goal-fund', (g) => ({ ...g, showOnDashboard: false }))
      renderDashboard(<GoalDashboardLoaded />)
      await findPending('Rent')
      await screen.findByText('goal dashboard loaded')

      expect(screen.queryByRole('region', { name: 'Goals' })).not.toBeInTheDocument()
      const waiting = screen.getByRole('region', { name: 'Waiting to confirm' })
      expect(waiting.previousElementSibling).toBe(grid())
    })
  })
})
