/** A plain `YYYY-MM-DD` date: formatted in UTC so no local time zone shifts it a day. */
export const FUEL_DATE_OPTIONS: Intl.DateTimeFormatOptions = {
  dateStyle: 'medium',
  timeZone: 'UTC',
}

/** The chart's axis dates: short, with the year only when the history spans more than one. */
export function fuelAxisDateOptions(dates: string[]): Intl.DateTimeFormatOptions {
  const oneYear = new Set(dates.map((date) => date.slice(0, 4))).size <= 1
  return oneYear
    ? { month: 'short', day: 'numeric', timeZone: 'UTC' }
    : { dateStyle: 'short', timeZone: 'UTC' }
}
