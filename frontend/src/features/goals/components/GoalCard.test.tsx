import { describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import { ThemeProvider } from '@mui/material/styles'
import { http, HttpResponse } from 'msw'
import type { Goal } from '../../../api/goals/goals'
import {
  projectionFor,
  seedGoalCar,
  seedGoalFund,
  seedGoalOld,
} from '../../../mocks/handlers/goals'
import { server } from '../../../mocks/server'
import { renderWithRouter } from '../../../test/utils/testUtils'
import { getTheme } from '../../../theme'
import { GoalCard } from './GoalCard'

function renderCard(goal: Goal) {
  renderWithRouter(
    <ul>
      <GoalCard
        goal={goal}
        toggling={false}
        onToggle={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />
    </ul>,
  )
  return within(screen.getByRole('listitem'))
}

/** The value written under a card's small label. */
function valueOf(card: ReturnType<typeof renderCard>, label: string) {
  return card.getByText(label).nextElementSibling?.textContent
}

describe('GoalCard', () => {
  it('names a dated goal that is short, with its ring, values and line', () => {
    const card = renderCard(seedGoalCar)

    expect(card.getByRole('heading', { name: 'Car', level: 2 })).toBeInTheDocument()
    expect(card.getByRole('link', { name: 'Car' })).toHaveAttribute('href', '/goals/goal-car')
    expect(card.getByText('By November 2028')).toBeInTheDocument()
    expect(card.getByText('Short')).toBeInTheDocument()
    expect(card.getByRole('progressbar', { name: 'Progress of Car' })).toHaveAttribute(
      'aria-valuenow',
      '37.5',
    )
    expect(card.getByText('37.5%')).toBeInTheDocument()
    expect(valueOf(card, 'Have')).toBe('30,000.00')
    expect(valueOf(card, 'Target amount')).toBe('80,000.00')
    expect(valueOf(card, 'Monthly')).toBe('2,000.00')
    expect(card.getByText('Short by 5,000.00 by November 15, 2028')).toBeInTheDocument()
  })

  it('says when a goal without a target date is reached', () => {
    const card = renderCard(seedGoalFund)

    expect(card.getByText('No target date')).toBeInTheDocument()
    expect(card.getByText('On track')).toBeInTheDocument()
    expect(card.getByText('Reached in 2 years 6 months')).toBeInTheDocument()
    expect(card.queryByText('Short')).not.toBeInTheDocument()
  })

  it('gives no verdict to a goal with no date that is not reached within the projection', () => {
    const card = renderCard({
      ...seedGoalCar,
      targetDate: null,
      projectedShortfall: null,
      monthsToTarget: null,
    })

    expect(card.getByText('Not reached within 50 years')).toBeInTheDocument()
    expect(card.queryByText('On track')).not.toBeInTheDocument()
    expect(card.queryByText('Short')).not.toBeInTheDocument()
  })

  it('draws that goal in gold, as the dashboard does', async () => {
    const theme = getTheme('light')
    renderWithRouter(
      <ThemeProvider theme={theme}>
        <ul>
          <GoalCard
            goal={{
              ...seedGoalCar,
              targetDate: null,
              projectedShortfall: null,
              monthsToTarget: null,
            }}
            toggling={false}
            onToggle={vi.fn()}
            onEdit={vi.fn()}
            onDelete={vi.fn()}
          />
        </ul>
      </ThemeProvider>,
    )

    expect(screen.getByRole('progressbar', { name: /progress/i })).toHaveStyle({
      color: theme.palette.gold,
    })
    const band = await screen.findByRole('img', { name: /projection/i })
    expect(band.querySelector('path[stroke]')).toHaveAttribute('stroke', theme.palette.gold)
  })

  it('is on track when a dated goal projects a surplus', () => {
    const card = renderCard({ ...seedGoalCar, projectedShortfall: -300 })

    // The chip and the status line.
    expect(card.getAllByText('On track')).toHaveLength(2)
    expect(card.queryByText('Short')).not.toBeInTheDocument()
  })

  it('is on track once the target amount is reached, the ring full and the percent kept', () => {
    const card = renderCard({
      ...seedGoalCar,
      targetReached: true,
      progressPercent: 125,
      projectedShortfall: -300,
    })

    expect(card.getByText('Target reached')).toBeInTheDocument()
    expect(card.queryByText('Short')).not.toBeInTheDocument()
    expect(card.getByText('125.0%')).toBeInTheDocument()
    expect(card.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100')
  })

  it("draws the band from the projection's scenarios against the target amount", async () => {
    server.use(
      http.get('/api/goals/:id/projection', () => {
        const projection = projectionFor(seedGoalCar)
        const values = { PESSIMISTIC: 20000, BASE: 40000, OPTIMISTIC: 80000 }
        return HttpResponse.json({
          ...projection,
          scenarios: projection.scenarios.map((scenario) => ({
            ...scenario,
            points: [
              { month: '2026-11', value: 0 },
              { month: '2026-12', value: values[scenario.scenario] },
            ],
          })),
        })
      }),
    )
    const card = renderCard(seedGoalCar)

    const band = await card.findByRole('img', {
      name: 'Projection of Car, from the pessimistic to the optimistic case, against the target amount',
    })

    const paths = [...band.querySelectorAll('path')].map((path) => path.getAttribute('d'))
    expect(paths).toEqual(['M0 67 L300 3 L300 51 L0 67 Z', 'M0 67 L300 35'])
    expect(band.querySelector('line')).toHaveAttribute('y1', '3')
  })

  it('offers a retry when the projection cannot load', async () => {
    server.use(
      http.get('/api/goals/:id/projection', () =>
        HttpResponse.json({ type: 'urn:my-finances:error:internal-error' }, { status: 500 }),
      ),
    )
    const card = renderCard(seedGoalCar)

    expect(await card.findByRole('button', { name: 'Retry' })).toBeInTheDocument()
    expect(card.getByText('Short by 5,000.00 by November 15, 2028')).toBeInTheDocument()
  })

  it('gives an archived goal no estimate and a disabled dashboard switch', () => {
    const asked = vi.fn()
    server.use(
      http.get('/api/goals/:id/projection', () => {
        asked()
        return HttpResponse.json(projectionFor(seedGoalOld))
      }),
    )
    const card = renderCard(seedGoalOld)

    expect(card.getByText('Archived')).toBeInTheDocument()
    expect(card.queryByText('On track')).not.toBeInTheDocument()
    expect(card.queryByText('Short')).not.toBeInTheDocument()
    expect(card.queryByRole('img')).not.toBeInTheDocument()
    expect(card.getByRole('switch', { name: 'Show Old project on the dashboard' })).toBeDisabled()
    expect(asked).not.toHaveBeenCalled()
  })
})
