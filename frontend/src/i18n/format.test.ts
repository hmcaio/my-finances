import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  formatAxisDate,
  formatDate,
  formatDateTime,
  formatDayHeader,
  formatMoney,
  formatMonthName,
  formatMonthYear,
  formatNumber,
  formatTime,
} from './format'

describe('formatMoney', () => {
  it('formats with a thousands separator and 2 decimals in en', () => {
    expect(formatMoney(1234.5, 'en')).toBe('1,234.50')
  })

  it('formats with a thousands separator and 2 decimals in pt-BR', () => {
    expect(formatMoney(1234.5, 'pt-BR')).toBe('1.234,50')
  })

  it('rounds to 2 decimals', () => {
    expect(formatMoney(10, 'en')).toBe('10.00')
    expect(formatMoney(10, 'pt-BR')).toBe('10,00')
  })
})

describe('formatNumber', () => {
  it('formats liters at 3 decimals', () => {
    expect(formatNumber(45.5, 'en', 3)).toBe('45.500')
    expect(formatNumber(45.5, 'pt-BR', 3)).toBe('45,500')
  })

  it('formats odometer/km at 1 decimal with a thousands separator', () => {
    expect(formatNumber(12345.6, 'en', 1)).toBe('12,345.6')
    expect(formatNumber(12345.6, 'pt-BR', 1)).toBe('12.345,6')
  })

  it('formats at 2 decimals', () => {
    expect(formatNumber(7, 'en', 2)).toBe('7.00')
    expect(formatNumber(7, 'pt-BR', 2)).toBe('7,00')
  })
})

describe('date formats', () => {
  // The suite pins America/Sao_Paulo (vite.config.ts); each case also runs in zones east and west
  // of Greenwich, since a calendar date must never shift a day in either direction.
  const zones = ['America/Sao_Paulo', 'UTC', 'Pacific/Kiritimati', 'Pacific/Pago_Pago']

  afterEach(() => vi.unstubAllEnvs())

  describe.each(zones)('in %s', (zone) => {
    beforeEach(() => vi.stubEnv('TZ', zone))

    it.each([
      ['en', 'Dec 08, 2026'],
      ['pt-BR', '08 de dez. de 2026'],
    ] as const)('formats a full date in %s', (locale, expected) => {
      expect(formatDate('2026-12-08', locale)).toBe(expected)
    })

    it('keeps the first and last day of a year on their day', () => {
      expect(formatDate('2026-01-01', 'en')).toBe('Jan 01, 2026')
      expect(formatDate('2026-12-31', 'pt-BR')).toBe('31 de dez. de 2026')
    })

    it.each([
      ['en', 'Dec 2026'],
      ['pt-BR', 'dez. de 2026'],
    ] as const)('formats a month with its year in %s', (locale, expected) => {
      expect(formatMonthYear('2026-12', locale)).toBe(expected)
      expect(formatMonthYear('2026-12-31', locale)).toBe(expected)
    })

    it.each([
      ['en', 'December'],
      ['pt-BR', 'dezembro'],
    ] as const)('formats a bare month in %s', (locale, expected) => {
      expect(formatMonthName('2026-12', locale)).toBe(expected)
      expect(formatMonthName('2026-12-01', locale)).toBe(expected)
    })

    it.each([
      ['en', 'Tue, Dec 8'],
      ['pt-BR', 'ter., 8 de dez.'],
    ] as const)('formats a day header in %s without the current year', (locale, expected) => {
      expect(formatDayHeader('2026-12-08', '2026-12-11', locale)).toBe(expected)
    })

    it.each([
      ['en', 'Mon, Dec 8, 2025'],
      ['pt-BR', 'seg., 8 de dez. de 2025'],
    ] as const)('adds the year to a day header of another year in %s', (locale, expected) => {
      expect(formatDayHeader('2025-12-08', '2026-01-02', locale)).toBe(expected)
    })

    it('formats a plain date in a custom shape for a chart axis', () => {
      expect(formatAxisDate('2026-12-08', 'en', 'monthDay')).toBe('Dec 8')
      expect(formatAxisDate('2026-12-08', 'pt-BR', 'month')).toBe('dez.')
      expect(formatAxisDate('2026-12', 'en', 'month')).toBe('Dec')
      expect(formatAxisDate('2026-12-08', 'en', 'numeric')).toBe('12/8/26')
      expect(formatAxisDate('2026-12-08', 'pt-BR', 'numeric')).toBe('08/12/2026')
    })
  })

  // An instant shows in the viewer's zone: 19:28 UTC is 16:28 in Sao Paulo.
  const instant = '2026-12-08T19:28:00Z'

  it.each([
    ['en', '04:28 PM'],
    ['pt-BR', '16:28'],
  ] as const)('formats the time of an instant in %s', (locale, expected) => {
    expect(formatTime(instant, locale)).toBe(expected)
    expect(formatTime(new Date(instant), locale)).toBe(expected)
  })

  it.each([
    ['en', 'Dec 08, 2026, 4:28 PM'],
    ['pt-BR', '08 de dez. de 2026, 16:28'],
  ] as const)('formats the date and time of an instant in %s', (locale, expected) => {
    expect(formatDateTime(instant, locale)).toBe(expected)
  })

  it('pads the hour of a morning time in pt-BR only', () => {
    expect(formatDateTime('2026-12-08T12:05:00Z', 'pt-BR')).toBe('08 de dez. de 2026, 09:05')
    expect(formatDateTime('2026-12-08T12:05:00Z', 'en')).toBe('Dec 08, 2026, 9:05 AM')
  })

  it('moves an instant to the viewer zone, so it can be another day', () => {
    vi.stubEnv('TZ', 'Asia/Tokyo')
    expect(formatDateTime('2026-12-08T19:28:00Z', 'en')).toBe('Dec 09, 2026, 4:28 AM')
  })
})
