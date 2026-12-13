import type { Goal } from '../../../api/goals/goals'
import { goalStatusLine } from './goalStatusLine'

/** How a goal stands, as its list card and its page badge it (F046, F049). */
export function goalStanding(goal: Goal) {
  const archived = goal.status === 'ARCHIVED'
  // A surplus is a shortfall of zero or less, which the status line already calls on track.
  const { kind } = goalStatusLine(goal)
  const short = !goal.targetReached && kind === 'short'
  const outOfReach = !goal.targetReached && kind === 'notWithin50Years'
  // Gold, as on the dashboard.
  const lagging = short || outOfReach
  return { archived, short, outOfReach, lagging }
}
