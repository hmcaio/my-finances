import { describe, expect, it } from 'vitest'
import i18n from '../../../i18n/i18n'
import { formatMonthsDuration } from './goalFormat'

describe('formatMonthsDuration', () => {
  it.each([
    [0, '0 months', '0 meses'],
    [1, '1 month', '1 mês'],
    [11, '11 months', '11 meses'],
    [12, '1 year', '1 ano'],
    [13, '1 year 1 month', '1 ano e 1 mês'],
    [24, '2 years', '2 anos'],
    [27, '2 years 3 months', '2 anos e 3 meses'],
    [600, '50 years', '50 anos'],
  ])('writes %i months as "%s" and "%s"', (months, en, ptBr) => {
    expect(formatMonthsDuration(months, i18n.getFixedT('en', 'goals'))).toBe(en)
    expect(formatMonthsDuration(months, i18n.getFixedT('pt-BR', 'goals'))).toBe(ptBr)
  })
})
