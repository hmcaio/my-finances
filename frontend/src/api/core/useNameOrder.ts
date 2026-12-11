import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import type { Translate } from '../../i18n/translate'
import { useLocale } from '../../providers/locale/useLocale'
import { sortByName } from '../../utils/sortByName'

/**
 * A query `select` listing rows by the name on screen, re-applied when the language changes.
 * `nameOf` must be stable (module level), or every render re-sorts.
 */
export function useNameOrder<T>(nameOf: (item: T, t: Translate) => string) {
  const { locale } = useLocale()
  const { t } = useTranslation('common')
  return useCallback(
    (items: T[]) => sortByName(items, (item) => nameOf(item, t), locale),
    [nameOf, t, locale],
  )
}
