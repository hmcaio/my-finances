/**
 * The description suggestion list (F042, PRD S6.1): from the rows an endpoint returns (the latest
 * entry per description, newest first), the rows the form can use, one per description, ranked
 * and capped. Pure: the whole list is filtered in the browser, so typed text never reaches a
 * request.
 */

/** The most rows the list shows. */
export const SUGGESTION_LIMIT = 8

export interface DescriptionSuggestion<R> {
  /** The latest spelling of the description, trimmed: what a pick puts in the field. */
  description: string
  /** The row a pick fills the other fields from. */
  row: R
}

export interface SuggestOptions<R> {
  /** Whether the form can use the row at all (its category is offered); default every row. */
  isValid?: (row: R) => boolean
  /** Whether the row is in the selected category: such rows fill first and rank first. */
  isPreferred?: (row: R) => boolean
}

/**
 * Trimmed, lower-cased, accents stripped. The backend groups with the same fold
 * (`lower(unaccent(btrim(...)))` in the two `*JpaRepository.findDescriptionSuggestions`): change
 * them together.
 */
export function normalizeDescription(text: string): string {
  return text.trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

/**
 * The suggestions for `input`: none while it is blank; otherwise each description containing it
 * (case and accents ignored), the ones used in the preferred category first, then the most
 * recently used, at most {@link SUGGESTION_LIMIT}. `rows` must be newest first.
 */
export function suggestDescriptions<R extends { description: string }>(
  rows: readonly R[],
  input: string,
  { isValid = () => true, isPreferred = () => false }: SuggestOptions<R> = {},
): DescriptionSuggestion<R>[] {
  const needle = normalizeDescription(input)
  if (needle === '') return []

  // Insertion order is newest first, so each group's first row carries the latest spelling.
  const groups = new Map<string, { index: number; row: R }[]>()
  rows.forEach((row, index) => {
    if (!isValid(row)) return
    const key = normalizeDescription(row.description)
    if (!key.includes(needle)) return
    groups.set(key, [...(groups.get(key) ?? []), { index, row }])
  })

  return [...groups.values()]
    .map((group) => {
      const preferred = group.find(({ row }) => isPreferred(row))
      const fill = preferred ?? group[0]
      return { description: group[0].row.description.trim(), fill, preferred: !!preferred }
    })
    .sort((a, b) => Number(b.preferred) - Number(a.preferred) || a.fill.index - b.fill.index)
    .slice(0, SUGGESTION_LIMIT)
    .map(({ description, fill }) => ({ description, row: fill.row }))
}
