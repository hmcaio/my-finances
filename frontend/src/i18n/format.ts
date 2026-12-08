import type { Locale } from '../providers/locale/useLocale'

/**
 * Locale-aware formatters backing every number/date shown in the UI (F033/ADR 0027), replacing
 * every ad hoc `.toFixed()` call and the two hardcoded `'en-US'` date formats that predated real
 * i18n. `pt-BR` renders `1.234,56` / `16 de março de 2026`; `en` renders `1,234.56` /
 * `March 16, 2026` - same precision as before per call site, just locale-driven now. Amounts stay
 * symbol-less in both locales (PRD S3/S6.14): introducing `R$`/`$` is a separate, unrelated
 * decision this feature doesn't make.
 */

/** Money: always 2 decimal places (root CLAUDE.md's `numeric(19,2)` precision), no currency symbol. */
export function formatMoney(amount: number, locale: Locale): string {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount)
}

/** Money with its sign spelled out and set apart ("+ 1.00", "− 1.00"); zero carries none. */
export function formatSignedMoney(amount: number, locale: Locale): string {
  const sign = amount > 0 ? '+ ' : amount < 0 ? '− ' : ''
  return `${sign}${formatMoney(Math.abs(amount), locale)}`
}

/** A plain number at a fixed decimal precision (2 money-equivalent, 3 liters, 1 odometer/km, ...). */
export function formatNumber(value: number, locale: Locale, fractionDigits: number): string {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(value)
}

/** A short axis figure: "40k" / "40 mil". */
export function formatCompactNumber(value: number, locale: Locale): string {
  return new Intl.NumberFormat(locale, { notation: 'compact' }).format(value).replace(/K$/, 'k')
}

/**
 * A quantity of units (cotas, shares, coins): as many decimals as it has, up to the 8 the backend
 * stores (F038), none padded - `40` stays `40`, `0.12345678` keeps all eight.
 */
export function formatQuantity(value: number, locale: Locale): string {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 8,
  }).format(value)
}

/**
 * A unit price (F038): money-style two decimals at least, more only when the price has them (the
 * backend keeps 8), so a sub-cent price is not rounded away.
 */
export function formatUnitPrice(value: number, locale: Locale): string {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 8,
  }).format(value)
}

/**
 * A date (or date+time, via `options`) in the active locale. Defaults to a long calendar date
 * (`dateStyle: 'long'`: "March 16, 2026" / "16 de março de 2026"); pass `options` for a different
 * shape, e.g. a time-of-day label (`{ hour: '2-digit', minute: '2-digit' }`).
 */
export function formatDate(
  date: Date | string,
  locale: Locale,
  options: Intl.DateTimeFormatOptions = { dateStyle: 'long' },
): string {
  const d = typeof date === 'string' ? new Date(date) : date
  return new Intl.DateTimeFormat(locale, options).format(d)
}

/** A `YYYY-MM` month in the active locale, "March 2026" unless `options` says otherwise. */
export function formatMonth(
  month: string,
  locale: Locale,
  options: Intl.DateTimeFormatOptions = { month: 'long', year: 'numeric' },
): string {
  const [year, number] = month.split('-').map(Number)
  // A local date: parsing the string would give UTC midnight, the month before west of Greenwich.
  return formatDate(new Date(year, number - 1, 1), locale, options)
}

/** A `YYYY-MM-DD` day in the active locale, with the year only when it is not `today`'s. */
export function formatDay(
  date: string,
  today: string,
  locale: Locale,
  options: Intl.DateTimeFormatOptions,
): string {
  const [year, month, day] = date.split('-').map(Number)
  // A local Date: `new Date(date)` is UTC midnight, the previous day west of Greenwich.
  return formatDate(new Date(year, month - 1, day), locale, {
    ...options,
    ...(date.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }),
  })
}
