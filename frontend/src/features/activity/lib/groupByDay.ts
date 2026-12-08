import type { AuditLogEntry } from '../../../api/auditLog/auditLog'
import type { Locale } from '../../../providers/locale/useLocale'
import { formatDay } from '../../../i18n/format'
import { toLocalDate } from '../../../utils/localDate'

export interface AuditLogDayGroup {
  /** `YYYY-MM-DD` in the viewer's local time zone. */
  dateKey: string
  /** The day in words, with its weekday, and its year when it is not today's. */
  label: string
  entries: AuditLogEntry[]
}

/**
 * Groups a page of audit entries by day in the viewer's local time zone (F025 spec's Activity
 * page, PRD S6.12: "grouped by day in the viewer's local time zone") - `occurredAt` is a UTC
 * instant, so an entry near midnight can fall on a different local day than its UTC date. Entries
 * are expected newest-first (the API's own order); groups come out in that same order, and each
 * group's entries keep their relative order.
 *
 * <p>The day *boundary* follows the viewer's local time zone (`toLocalDate`, which reads the
 * runtime's zone); the *label* follows `locale` (F033/ADR 0027).
 */
export function groupEntriesByLocalDay(
  entries: AuditLogEntry[],
  locale: Locale,
  today: string,
): AuditLogDayGroup[] {
  const groups: AuditLogDayGroup[] = []
  for (const entry of entries) {
    const dateKey = toLocalDate(new Date(entry.occurredAt))
    const lastGroup = groups.at(-1)
    if (lastGroup && lastGroup.dateKey === dateKey) {
      lastGroup.entries.push(entry)
    } else {
      groups.push({
        dateKey,
        label: formatDay(dateKey, today, locale, {
          weekday: 'long',
          month: 'long',
          day: 'numeric',
        }),
        entries: [entry],
      })
    }
  }
  return groups
}
