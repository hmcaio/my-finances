import { describe, expect, it } from 'vitest'
import { resources } from './i18n'

describe('locale wording (#377)', () => {
  it.each(['en', 'pt-BR'] as const)(
    'the Fuel page text promises no L/km figure, which the page does not show (%s)',
    (locale) => {
      expect(resources[locale].fuel.description).not.toContain('L/km')
    },
  )
})
