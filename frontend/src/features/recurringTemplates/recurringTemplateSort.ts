import type { RecurringTemplate } from '../../api/recurringTemplates/recurringTemplates'
import type { Locale } from '../../providers/locale/useLocale'

/** After every real day: a template with no version effective yet has none. */
const NO_DAY = Number.MAX_SAFE_INTEGER

/**
 * The templates table's order: active before stopped (a stopped one keeps its day), then day of
 * month, then description. The API returns database order.
 */
export function sortRecurringTemplates(
  templates: readonly RecurringTemplate[],
  locale: Locale,
): RecurringTemplate[] {
  return [...templates].sort(
    (a, b) =>
      Number(b.active) - Number(a.active) ||
      (a.currentDayOfMonth ?? NO_DAY) - (b.currentDayOfMonth ?? NO_DAY) ||
      a.description.localeCompare(b.description, locale),
  )
}
