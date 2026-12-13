import { describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { Route, Routes } from 'react-router-dom'
import type { Goal } from '../../api/goals/goals'
import { goalsStore, seedGoalCar } from '../../mocks/handlers/goals'
import { server } from '../../mocks/server'
import { expectUpLink } from '../../test/contracts/upLink'
import { renderWithRouter } from '../../test/utils/testUtils'
import { GoalDetailPage } from './GoalDetailPage'

function renderDetail(id: string) {
  renderWithRouter(
    <Routes>
      <Route path="/goals/:id" element={<GoalDetailPage />} />
      <Route path="/goals" element={<h1>Goals list</h1>} />
    </Routes>,
    { initialEntries: [`/goals/${id}`] },
  )
  return userEvent.setup()
}

describe('GoalDetailPage', () => {
  /** The car goal with these fields changed. */
  function serveGoal(changes: Partial<Goal>) {
    server.use(http.get('/api/goals/:id', () => HttpResponse.json({ ...seedGoalCar, ...changes })))
  }

  const hero = async (name = 'Car') => within(await screen.findByRole('region', { name }))

  it('heads the page with the goal and the month it is due, above its three sections', async () => {
    renderDetail('goal-car')

    expect(await screen.findByRole('heading', { level: 1, name: 'Car' })).toBeInTheDocument()
    expect(screen.getByText('By Nov 2028')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Allocation' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Progress and projection' })).toBeInTheDocument()
    expect(await screen.findByRole('group', { name: 'Tesouro Selic 2029' })).toBeInTheDocument()
    expect(
      await screen.findByRole('img', {
        name: 'Value of the goal: history as of its current allocation, then three projected scenarios, against the target',
      }),
    ).toBeInTheDocument()
    expectUpLink('Goals', '/goals')
    expect(screen.queryByRole('button', { name: 'Edit goal' })).not.toBeInTheDocument()
  })

  it('leads with what it has, against the target, and the plan beside it', async () => {
    serveGoal({ projectedShortfall: 1234.5, notes: 'The family car' })
    renderDetail('goal-car')

    const card = await hero()
    expect(card.getByText('Have')).toBeInTheDocument()
    expect(card.getByText('30,000.00')).toBeInTheDocument()
    expect(card.getByText('of 80,000.00')).toBeInTheDocument()
    expect(card.getByText('37.5%')).toBeInTheDocument()
    expect(card.getByText('Short')).toBeInTheDocument()
    expect(card.getByText('Short by 1,234.50 by Nov 15, 2028')).toBeInTheDocument()
    expect(card.getByText('Planned monthly contribution').parentElement).toHaveTextContent(
      '2,000.00',
    )
    const returns = within(card.getByRole('group', { name: 'Expected real returns' }))
    for (const [label, value] of [
      ['Pessimistic', '2%'],
      ['Base', '4%'],
      ['Optimistic', '6%'],
    ]) {
      expect(returns.getByText(label).parentElement).toHaveTextContent(`${label}${value}`)
    }
    expect(card.getByText('The family car')).toBeInTheDocument()
  })

  it('badges a goal whose target is reached and shows its status when not active', async () => {
    server.use(
      http.get('/api/goals/:id', () =>
        HttpResponse.json({
          id: 'goal-car',
          name: 'Car',
          notes: 'The family car',
          targetAmount: 80000,
          targetDate: null,
          plannedMonthlyContribution: 0,
          returnPessimistic: 1,
          returnBase: 2,
          returnOptimistic: 3,
          status: 'ACHIEVED',
          showOnDashboard: true,
          allocatedValue: 90000,
          progressPercent: 112.5,
          targetReached: true,
          projectedShortfall: null,
          monthsToTarget: 0,
          allocations: [],
        }),
      ),
    )
    renderDetail('goal-car')

    expect((await screen.findAllByText('Target reached')).length).toBe(1)
    expect(screen.getByText('Achieved')).toBeInTheDocument()
    expect(screen.getByText('The family car')).toBeInTheDocument()
    expect(screen.getByText('No target date')).toBeInTheDocument()
  })

  it('shows a delayed skeleton while the goal loads', async () => {
    server.use(
      http.get('/api/goals/:id', async () => {
        await delay(400)
        return HttpResponse.json({}, { status: 500 })
      }),
    )
    renderDetail('goal-car')

    expect(await screen.findByRole('status', { name: 'Loading the goal' })).toBeInTheDocument()
  })

  it('says the goal was not found for an unknown id', async () => {
    renderDetail('goal-nope')

    expect(await screen.findByText('Goal not found.')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Allocation' })).not.toBeInTheDocument()
  })

  it('edits the goal from the page', async () => {
    const user = renderDetail('goal-car')
    await screen.findByRole('heading', { level: 1, name: 'Car' })

    await user.click(screen.getByRole('button', { name: 'Actions for Car' }))
    await user.click(screen.getByRole('menuitem', { name: 'Edit' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit goal' })
    await user.clear(within(dialog).getByLabelText(/^Name( \*)?$/))
    await user.type(within(dialog).getByLabelText(/^Name( \*)?$/), 'New car')
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'New car' })).toBeInTheDocument()
  })

  it('deletes from the menu after a confirmation and goes to the goals list', async () => {
    const user = renderDetail('goal-car')
    await screen.findByRole('heading', { level: 1, name: 'Car' })

    await user.click(screen.getByRole('button', { name: 'Actions for Car' }))
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }))
    const dialog = within(await screen.findByRole('dialog', { name: 'Delete goal' }))
    expect(dialog.getByText('Its allocations are freed.')).toBeInTheDocument()
    await user.click(dialog.getByRole('button', { name: 'Delete' }))

    expect(await screen.findByRole('heading', { name: 'Goals list' })).toBeInTheDocument()
    expect(goalsStore.find('goal-car')).toBeUndefined()
  })
})
