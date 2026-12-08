import { describe, expect, it } from 'vitest'
import { formatEntryAmount, ledgerEntryStyle } from './ledgerEntryStyle'

describe('ledgerEntryStyle', () => {
  it.each([
    ['INCOME', 'teal', 'primary.main', '+ ', 'type.income'],
    ['EXPENSE', 'rust', 'error.main', '− ', 'type.expense'],
    ['TRANSFER', 'grey', 'text.primary', '', 'type.transfer'],
  ] as const)('%s', (type, tone, color, sign, labelKey) => {
    expect(ledgerEntryStyle(type)).toEqual({ tone, color, sign, labelKey })
  })
})

describe('formatEntryAmount', () => {
  it('signs income and expense and leaves a transfer unsigned', () => {
    expect(formatEntryAmount('INCOME', 3000, 'en')).toBe('+ 3,000.00')
    expect(formatEntryAmount('EXPENSE', 42.5, 'en')).toBe('− 42.50')
    expect(formatEntryAmount('TRANSFER', 200, 'en')).toBe('200.00')
  })

  it('uses the active locale for the number', () => {
    expect(formatEntryAmount('EXPENSE', 1234.5, 'pt-BR')).toBe('− 1.234,50')
  })
})
