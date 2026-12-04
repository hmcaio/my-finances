import { normalizeDescription } from '../utils/descriptionSuggestions'

/**
 * The backend's `findDescriptionSuggestions` over a mock store (F042): the latest row per `groupKey`
 * (built on the folded description), newest first by date, a later-added row winning a same-day tie
 * (the store has no `created_at`).
 */
export function latestPerDescription<T extends { date: string; description: string }>(
  rows: readonly T[],
  groupKey: (row: T, folded: string) => string,
): T[] {
  const newestFirst = rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => b.row.date.localeCompare(a.row.date) || b.index - a.index)
    .map(({ row }) => row)
  const latest = new Map<string, T>()
  for (const row of newestFirst) {
    const key = groupKey(row, normalizeDescription(row.description))
    if (!latest.has(key)) latest.set(key, row)
  }
  return [...latest.values()]
}
