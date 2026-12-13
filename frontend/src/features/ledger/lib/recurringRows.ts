import type { CategoryType } from '../../../api/categories/categories'
import type {
  LedgerEntry,
  LedgerPendingOccurrence,
  LedgerRecurring,
} from '../../../api/ledger/ledger'
import type { Locale } from '../../../providers/locale/useLocale'
import { compareNames } from '../../../utils/sortByName'

export type RecurringStatus = 'confirmed' | 'pending' | 'upcoming'

interface RowFields {
  key: string
  date: string
  description: string
  type: CategoryType
  amount: number
  categoryId: string
  accountId: string
}

/** One row of the Recurring section, whichever of the response's three lists it came from. */
export type RecurringRow = RowFields &
  (
    | { status: 'confirmed'; entry: LedgerEntry }
    | { status: 'pending'; occurrence: LedgerPendingOccurrence }
    | { status: 'upcoming' }
  )

/**
 * The three lists as one, by date, then description (F043). A pending or upcoming occurrence has
 * no type of its own: its category's says which way the money goes.
 */
export function recurringRows(
  recurring: LedgerRecurring,
  categoryType: (categoryId: string) => CategoryType | undefined,
  locale: Locale,
): RecurringRow[] {
  const typeOf = (categoryId: string) => categoryType(categoryId) ?? 'EXPENSE'
  const rows: RecurringRow[] = [
    ...recurring.confirmed.map((entry) => ({
      status: 'confirmed' as const,
      key: `confirmed-${entry.id}`,
      date: entry.date,
      description: entry.description,
      type: entry.type as CategoryType,
      amount: entry.amount,
      categoryId: entry.categoryId ?? '',
      accountId: entry.accountId ?? '',
      entry,
    })),
    ...recurring.pending.map((occurrence) => ({
      status: 'pending' as const,
      key: `pending-${occurrence.occurrenceId}`,
      date: occurrence.dueDate,
      description: occurrence.description,
      type: typeOf(occurrence.categoryId),
      amount: occurrence.amount,
      categoryId: occurrence.categoryId,
      accountId: occurrence.accountId,
      occurrence,
    })),
    ...recurring.upcoming.map((upcoming) => ({
      status: 'upcoming' as const,
      key: `upcoming-${upcoming.templateId}`,
      date: upcoming.dueDate,
      description: upcoming.description,
      type: typeOf(upcoming.categoryId),
      amount: upcoming.amount,
      categoryId: upcoming.categoryId,
      accountId: upcoming.accountId,
    })),
  ]
  const compare = compareNames(locale)
  return rows.toSorted(
    (a, b) => a.date.localeCompare(b.date) || compare(a.description, b.description),
  )
}
