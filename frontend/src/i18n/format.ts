import type { Locale } from '../providers/locale/useLocale'

/**
 * Locale-aware formatters backing every number/date shown in the UI (F033/ADR 0027), replacing
 * every ad hoc `.toFixed()` call and the two hardcoded `'en-US'` date formats that predated real
 * i18n. `pt-BR` renders `1.234,56`; `en` renders `1,234.56`. Amounts stay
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
 * The date formats (docs/conventions/frontend-i18n.md, "Dates"): one helper per use, so a caller
 * never picks its own `Intl` options. A calendar date arrives as `YYYY-MM-DD` and a month as
 * `YYYY-MM`; both are built as local dates, because parsing the string gives UTC midnight, the day
 * before west of Greenwich. An instant (`Date` or an ISO timestamp) shows in the viewer's zone.
 */

/** A `YYYY-MM-DD` day (or a `YYYY-MM` month, as its first day) as a local `Date`. */
function localDate(date: string): Date {
  const [year, month, day = 1] = date.split('-').map(Number)
  return new Date(year, month - 1, day)
}

function format(date: Date, locale: Locale, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(locale, options).format(date)
}

const FULL_DATE: Intl.DateTimeFormatOptions = { day: '2-digit', month: 'short', year: 'numeric' }
const MONTH_YEAR: Intl.DateTimeFormatOptions = { month: 'short', year: 'numeric' }

/** A `YYYY-MM-DD` date: "Dec 08, 2026" / "08 de dez. de 2026". */
export function formatDate(date: string, locale: Locale): string {
  return format(localDate(date), locale, FULL_DATE)
}

/** A `YYYY-MM` month with its year (a longer date is cut to its month): "Dec 2026" / "dez. de 2026". */
export function formatMonthYear(month: string, locale: Locale): string {
  return format(localDate(month.slice(0, 7)), locale, MONTH_YEAR)
}

/** A `YYYY-MM` month on its own (a longer date is cut to its month): "December" / "dezembro". */
export function formatMonthName(month: string, locale: Locale): string {
  return format(localDate(month.slice(0, 7)), locale, { month: 'long' })
}

/** A `YYYY-MM-DD` day as a header, with the year only when it is not `today`'s: "Tue, Dec 8" / "ter., 8 de dez.". */
export function formatDayHeader(date: string, today: string, locale: Locale): string {
  return format(localDate(date), locale, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    ...(date.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }),
  })
}

/** The time of day of an instant: "04:28 PM" / "16:28". */
export function formatTime(instant: Date | string, locale: Locale): string {
  return format(new Date(instant), locale, { hour: '2-digit', minute: '2-digit' })
}

/** An instant's date and time: "Dec 08, 2026, 4:28 PM" / "08 de dez. de 2026, 16:28". */
export function formatDateTime(instant: Date | string, locale: Locale): string {
  return format(new Date(instant), locale, {
    ...FULL_DATE,
    // pt-BR's 24-hour clock pads the hour ("09:05"), as the time-only format does; en does not.
    hour: locale === 'en' ? 'numeric' : '2-digit',
    minute: '2-digit',
  })
}

const AXIS_SHAPES = {
  month: { month: 'short' },
  monthDay: { month: 'short', day: 'numeric' },
  numeric: { dateStyle: 'short' },
} as const satisfies Record<string, Intl.DateTimeFormatOptions>

/** The shapes a chart axis (and the pending-occurrence date badge) writes a date in. */
export type AxisDateShape = keyof typeof AXIS_SHAPES

/**
 * A `YYYY-MM-DD` date (or `YYYY-MM` month) in a compact shape for a chart axis or the date badge:
 * "Dec" / "Dec 8" / "12/8/26". Every other use has a named helper above.
 */
export function formatAxisDate(date: string, locale: Locale, shape: AxisDateShape): string {
  return format(localDate(date), locale, AXIS_SHAPES[shape])
}
