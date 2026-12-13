import { describe, expect, it } from 'vitest'
import { resources } from './i18n'

function strings(value: unknown): string[] {
  return typeof value === 'string' ? [value] : Object.values(value as object).flatMap(strings)
}

describe('locale wording (#377)', () => {
  it('pt-BR calls a snapshot "registro", as GLOSSARY.md does, never "um valor"', () => {
    const snapshotCalledValue = /\b(registr\w+|adicion\w+)( como)?( um)?( novo)? valor(es)?\b/i

    expect(strings(resources['pt-BR']).filter((text) => snapshotCalledValue.test(text))).toEqual([])
  })

  it.each(['en', 'pt-BR'] as const)(
    'the Fuel page text promises no L/km figure, which the page does not show (%s)',
    (locale) => {
      expect(resources[locale].fuel.description).not.toContain('L/km')
    },
  )
})
