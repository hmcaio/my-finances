import type { Locale } from '../providers/locale/useLocale'

/**
 * Name order in the app's language: an accented letter sorts with its plain one. The API leaves
 * name order to the frontend (docs/conventions/list-order.md).
 */
export function compareNames(locale: Locale): (a: string, b: string) => number {
  return new Intl.Collator(locale).compare
}

/** `items` from A to Z by `nameOf`; equal names keep the order they came in. */
export function sortByName<T>(items: T[], nameOf: (item: T) => string, locale: Locale): T[] {
  const compare = compareNames(locale)
  return items.toSorted((a, b) => compare(nameOf(a), nameOf(b)))
}
