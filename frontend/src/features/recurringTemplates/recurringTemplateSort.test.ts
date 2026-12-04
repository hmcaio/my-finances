import { describe, expect, it } from 'vitest'
import type { RecurringTemplate } from '../../api/recurringTemplates/recurringTemplates'
import { seedRentRecurringTemplate } from '../../mocks/handlers/recurringTemplates'
import { sortRecurringTemplates } from './recurringTemplateSort'

function template(description: string, day: number | null, active = true): RecurringTemplate {
  return {
    ...seedRentRecurringTemplate,
    id: description,
    description,
    active,
    currentDayOfMonth: day,
  }
}

const sorted = (templates: RecurringTemplate[]) =>
  sortRecurringTemplates(templates, 'pt-BR').map((t) => t.description)

describe('sortRecurringTemplates', () => {
  it('orders by day of month, numerically', () => {
    expect(sorted([template('c', 10), template('a', 28), template('b', 2)])).toEqual([
      'b',
      'c',
      'a',
    ])
  })

  it('orders the same day by description, in the locale collation', () => {
    expect(sorted([template('Aluguel', 5), template('Zelo', 5), template('Água', 5)])).toEqual([
      'Água',
      'Aluguel',
      'Zelo',
    ])
  })

  it('puts stopped templates last, in the same order among themselves, whatever their day', () => {
    expect(
      sorted([
        template('stopped late', 20, false),
        template('active', 25),
        template('stopped early', 1, false),
      ]),
    ).toEqual(['active', 'stopped early', 'stopped late'])
  })

  it('puts a template with no day after the dated ones, stopped ones still last', () => {
    expect(
      sorted([
        template('stopped, no day', null, false),
        template('no day', null),
        template('stopped', 3, false),
        template('dated', 31),
      ]),
    ).toEqual(['dated', 'no day', 'stopped', 'stopped, no day'])
  })

  it('leaves the query data as it was', () => {
    const input = [template('b', 2), template('a', 1)]

    sortRecurringTemplates(input, 'en')

    expect(input.map((t) => t.description)).toEqual(['b', 'a'])
  })
})
