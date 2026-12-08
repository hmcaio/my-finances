/** A plain `YYYY-MM-DD` date: formatted in UTC so no local time zone shifts it a day. */
export const FUEL_DATE_OPTIONS: Intl.DateTimeFormatOptions = {
  dateStyle: 'medium',
  timeZone: 'UTC',
}
