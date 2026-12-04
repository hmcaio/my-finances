import { describe, expect, it } from 'vitest'
import {
  normalizeDescription,
  SUGGESTION_LIMIT,
  suggestDescriptions,
} from './descriptionSuggestions'

interface Row {
  description: string
  categoryId: string
  accountId: string
}

/** Newest first, as the endpoints return them. */
const rows: Row[] = [
  { description: 'Padaria Café', categoryId: 'bakery', accountId: 'a1' },
  { description: 'Uber', categoryId: 'transport', accountId: 'a1' },
  { description: ' café da manhã ', categoryId: 'food', accountId: 'a2' },
  { description: 'Café da Manhã', categoryId: 'bakery', accountId: 'a3' },
  { description: 'CAFE DA MANHA', categoryId: 'food', accountId: 'a4' },
]

const descriptions = (list: { description: string }[]) => list.map((s) => s.description)

describe('normalizeDescription', () => {
  it('trims, lower-cases and strips accents', () => {
    expect(normalizeDescription('  Café da MANHÃ ')).toBe('cafe da manha')
  })
})

describe('suggestDescriptions', () => {
  it('suggests nothing for a blank input', () => {
    expect(suggestDescriptions(rows, '')).toEqual([])
    expect(suggestDescriptions(rows, '   ')).toEqual([])
  })

  it('matches anywhere in the text, ignoring case and accents', () => {
    expect(descriptions(suggestDescriptions(rows, 'MANHA'))).toEqual(['café da manhã'])
    expect(descriptions(suggestDescriptions(rows, 'cafe'))).toEqual([
      'Padaria Café',
      'café da manhã',
    ])
    expect(suggestDescriptions(rows, 'xyz')).toEqual([])
  })

  it('merges spellings that differ only in case, accents or outer spaces, showing the latest', () => {
    const [suggestion] = suggestDescriptions(rows, 'manh')

    expect(suggestion.description).toBe('café da manhã')
    expect(suggestion.row.accountId).toBe('a2')
  })

  it('fills from the latest row in the selected category, else the latest overall', () => {
    const inBakery = suggestDescriptions(rows, 'manh', {
      isPreferred: (r) => r.categoryId === 'bakery',
    })
    const inTransport = suggestDescriptions(rows, 'manh', {
      isPreferred: (r) => r.categoryId === 'transport',
    })

    expect(inBakery[0].row.accountId).toBe('a3')
    expect(inBakery[0].description).toBe('café da manhã')
    expect(inTransport[0].row.accountId).toBe('a2')
  })

  it('ranks descriptions used in the selected category first, then by recency', () => {
    const list: Row[] = [
      { description: 'Bus A', categoryId: 'other', accountId: 'a1' },
      { description: 'Bus B', categoryId: 'transport', accountId: 'a1' },
      { description: 'Bus C', categoryId: 'other', accountId: 'a1' },
      { description: 'Bus D', categoryId: 'transport', accountId: 'a1' },
    ]

    expect(descriptions(suggestDescriptions(list, 'bus'))).toEqual([
      'Bus A',
      'Bus B',
      'Bus C',
      'Bus D',
    ])
    expect(
      descriptions(
        suggestDescriptions(list, 'bus', { isPreferred: (r) => r.categoryId === 'transport' }),
      ),
    ).toEqual(['Bus B', 'Bus D', 'Bus A', 'Bus C'])
  })

  it(`returns at most ${SUGGESTION_LIMIT} rows`, () => {
    const many = Array.from({ length: 12 }, (_, i) => ({
      description: `Market ${i}`,
      categoryId: 'food',
      accountId: 'a1',
    }))

    const result = suggestDescriptions(many, 'market')

    expect(SUGGESTION_LIMIT).toBe(8)
    expect(descriptions(result)).toEqual(many.slice(0, 8).map((r) => r.description))
  })

  it('leaves out rows the form cannot use, before grouping', () => {
    const onlyFood = suggestDescriptions(rows, 'cafe', { isValid: (r) => r.categoryId === 'food' })

    expect(onlyFood).toHaveLength(1)
    expect(onlyFood[0].description).toBe('café da manhã')
    expect(onlyFood[0].row.accountId).toBe('a2')
    expect(suggestDescriptions(rows, 'uber', { isValid: (r) => r.categoryId === 'food' })).toEqual(
      [],
    )
  })
})
