import type { AxisDateShape } from '../../i18n/format'

/** The chart's axis dates: short, with the year only when the history spans more than one. */
export function fuelAxisShape(dates: string[]): AxisDateShape {
  const oneYear = new Set(dates.map((date) => date.slice(0, 4))).size <= 1
  return oneYear ? 'monthDay' : 'numeric'
}
