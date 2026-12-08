import type { GoalPoint, ScenarioProjection } from '../../../api/goals/goals'

/** Room above and below the values, so the strokes at the edges are not cut. */
const PADDING = 3

export interface ProjectionBand {
  /** The shaded path, along the optimistic points and back along the pessimistic ones. */
  area: string
  /** The base scenario's line. */
  base: string
  /** Where the dashed target-amount line sits. */
  targetY: number
}

/**
 * The geometry of a goal card's projection band (PRD S6.17, F046): the three scenarios' points
 * spread over the width, from zero (or below, if a value is) up to the largest of the values and
 * the target amount. Chart geometry only; no figure is derived from it.
 */
export function projectionBand(
  scenarios: ScenarioProjection[],
  target: number,
  { width, height }: { width: number; height: number },
): ProjectionBand {
  const values = scenarios.flatMap((scenario) => scenario.points.map((point) => point.value))
  const top = Math.max(target, ...values)
  const bottom = Math.min(0, ...values)
  const y = (value: number) =>
    round(height - PADDING - ((value - bottom) / (top - bottom || 1)) * (height - 2 * PADDING))

  const coordinates = (name: ScenarioProjection['scenario']) => {
    const points: GoalPoint[] = scenarios.find((s) => s.scenario === name)?.points ?? []
    // A single point (the target month is this one) is drawn flat across the width.
    const drawn = points.length === 1 ? [points[0], points[0]] : points
    return drawn.map(
      (point, index) => `${round((index / (drawn.length - 1)) * width)} ${y(point.value)}`,
    )
  }
  const path = (points: string[]) => (points.length > 0 ? `M${points.join(' L')}` : '')

  const edge = [...coordinates('OPTIMISTIC'), ...coordinates('PESSIMISTIC').reverse()]
  return {
    area: edge.length > 0 ? `${path(edge)} Z` : '',
    base: path(coordinates('BASE')),
    targetY: y(target),
  }
}

function round(value: number): number {
  return Math.round(value * 100) / 100
}
