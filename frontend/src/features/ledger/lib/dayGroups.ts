import type { LedgerEntry } from '../../../api/ledger/ledger'
import { formatDate } from '../../../i18n/format'
import type { Locale } from '../../../providers/locale/useLocale'

export interface DayGroup {
  date: string
  entries: LedgerEntry[]
}

/** The entries under their dates, keeping the order the backend sent them in. */
export function groupByDay(entries: LedgerEntry[]): DayGroup[] {
  const groups: DayGroup[] = []
  for (const entry of entries) {
    const last = groups[groups.length - 1]
    if (last?.date === entry.date) last.entries.push(entry)
    else groups.push({ date: entry.date, entries: [entry] })
  }
  return groups
}

/** "Sun, Dec 6", with the year only for a day outside `today`'s. */
export function dayLabel(date: string, today: string, locale: Locale): string {
  const [year, month, day] = date.split('-').map(Number)
  // A local Date: `new Date(date)` is UTC midnight, the previous day west of Greenwich.
  return formatDate(new Date(year, month - 1, day), locale, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    ...(date.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }),
  })
}
