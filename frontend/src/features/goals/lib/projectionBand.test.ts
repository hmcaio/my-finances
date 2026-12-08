import { describe, expect, it } from 'vitest'
import type { ProjectionScenarioName, ScenarioProjection } from '../../../api/goals/goals'
import { projectionBand } from './projectionBand'

function scenario(name: ProjectionScenarioName, values: number[]): ScenarioProjection {
  return {
    scenario: name,
    annualReturn: 0,
    points: values.map((value, index) => ({ month: `2026-0${index + 1}`, value })),
    projectedValueAtTargetDate: null,
    shortfallAtTargetDate: null,
    requiredMonthlyContribution: null,
    monthsToTarget: null,
  }
}

const SIZE = { width: 300, height: 70 }

describe('projectionBand', () => {
  it('shades from the pessimistic to the optimistic points, around the base line', () => {
    const band = projectionBand(
      [
        scenario('PESSIMISTIC', [0, 25, 50]),
        scenario('BASE', [0, 50, 75]),
        scenario('OPTIMISTIC', [0, 75, 100]),
      ],
      100,
      SIZE,
    )

    expect(band.area).toBe('M0 67 L150 19 L300 3 L300 35 L150 51 L0 67 Z')
    expect(band.base).toBe('M0 67 L150 35 L300 19')
    expect(band.targetY).toBe(3)
  })

  it('scales to the largest value when a scenario passes the target amount', () => {
    const band = projectionBand(
      [
        scenario('PESSIMISTIC', [100, 100]),
        scenario('BASE', [100, 150]),
        scenario('OPTIMISTIC', [100, 200]),
      ],
      100,
      SIZE,
    )

    expect(band.targetY).toBe(35)
    expect(band.base).toBe('M0 35 L300 19')
  })

  it('draws a single point as a flat line across the width', () => {
    const band = projectionBand(
      [scenario('PESSIMISTIC', [50]), scenario('BASE', [50]), scenario('OPTIMISTIC', [50])],
      100,
      SIZE,
    )

    expect(band.base).toBe('M0 35 L300 35')
  })
})
