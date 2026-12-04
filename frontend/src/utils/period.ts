import { currentMonth, monthRange } from './localDate'

/**
 * The period a list is scoped to: one month, or a custom range where either bound may be empty
 * (both empty is "all time"). `month` is `YYYY-MM`, `from`/`to` are `YYYY-MM-DD` or `''`.
 */
export interface Period {
  scope: 'month' | 'range'
  month: string
  from: string
  to: string
}

export function currentMonthPeriod(): Period {
  return { scope: 'month', month: currentMonth(), from: '', to: '' }
}

/** The inclusive date bounds of `period`, leaving out an unset one. */
export function periodBounds({ scope, month, from, to }: Period): { from?: string; to?: string } {
  if (scope === 'month') return monthRange(month)
  return { ...(from && { from }), ...(to && { to }) }
}
