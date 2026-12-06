import { useState } from 'react'
import { format, isValid, parse } from 'date-fns'

// The range the pickers accept (their default `minDate`/`maxDate`). A year outside it is not
// emitted: every year being typed passes through 2, 20 and 202 first.
const FIRST_YEAR = 1900
const LAST_YEAR = 2099

// Local time both ways: no UTC conversion, so the calendar day never moves with the time zone.
function toDate(value: string, pattern: string): Date | null {
  return value === '' ? null : parse(value, pattern, new Date())
}

function toValue(date: Date | null, pattern: string): string {
  if (date === null || !isValid(date)) return ''
  const year = date.getFullYear()
  return year >= FIRST_YEAR && year <= LAST_YEAR ? format(date, pattern) : ''
}

/**
 * Bridges a string-valued parent to a controlled MUI picker. The picker's own `Date` is kept here,
 * so a half typed field stays on screen while the parent holds `''` (or ignores it).
 */
export function useDraftDate(value: string, pattern: 'yyyy-MM-dd' | 'yyyy-MM') {
  const [draft, setDraft] = useState(() => toDate(value, pattern))
  const [seen, setSeen] = useState(value)
  if (value !== seen) {
    setSeen(value)
    if (value !== toValue(draft, pattern)) setDraft(toDate(value, pattern))
  }
  return {
    draft,
    /** Takes the picker's new date and returns the string to hand to the parent. */
    edit(next: Date | null): string {
      setDraft(next)
      return toValue(next, pattern)
    },
    /** On leaving the field: shows the parent's value again if it did not take the edit. */
    reset() {
      if (value !== toValue(draft, pattern)) setDraft(toDate(value, pattern))
    },
  }
}
