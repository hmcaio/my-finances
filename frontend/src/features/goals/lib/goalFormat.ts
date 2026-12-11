import type { TFunction } from 'i18next'
import { formatNumber } from '../../../i18n/format'
import type { Locale } from '../../../providers/locale/useLocale'

/** A span of whole months in words: "11 months", "2 years", "2 years 3 months". */
export function formatMonthsDuration(months: number, t: TFunction<'goals'>): string {
  const years = Math.floor(months / 12)
  const rest = months % 12
  const monthsText = t('duration.months', { count: rest })
  if (years === 0) return monthsText
  const yearsText = t('duration.years', { count: years })
  return rest === 0
    ? yearsText
    : t('duration.yearsAndMonths', { years: yearsText, months: monthsText })
}

/** Progress as a percentage with one decimal; it may exceed 100. */
export function formatProgress(percent: number, locale: Locale): string {
  return formatNumber(percent, locale, 1)
}

/** The bar fills to 100 at most, whatever the progress. */
export function barValue(percent: number): number {
  return Math.min(100, Math.max(0, percent))
}

/** At most two decimal places in the typed text (the money and percentage columns' scale). */
export function hasAtMostTwoDecimals(text: string): boolean {
  return /^-?\d*(\.\d{0,2})?$/.test(text.trim())
}
