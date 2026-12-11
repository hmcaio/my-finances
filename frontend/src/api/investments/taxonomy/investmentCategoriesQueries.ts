import { useCallback } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { translateSeedName } from '../../../i18n/seedNames'
import { useLocale } from '../../../providers/locale/useLocale'
import { sortByName } from '../../../utils/sortByName'
import { API_KEY_ROOT, STALE_TIME } from '../../core/queryClient'
import { getInvestmentCategories, type InvestmentCategory } from './investmentCategories'

export const investmentCategoryKeys = {
  all: [API_KEY_ROOT, 'investment-categories'] as const,
  list: () => [...investmentCategoryKeys.all, 'list'] as const,
}

/** The two-level taxonomy (categories with their sub-categories nested), both levels by name. */
export function useInvestmentCategories() {
  const { locale } = useLocale()
  const { t } = useTranslation('common')
  const select = useCallback(
    (categories: InvestmentCategory[]) =>
      sortByName(
        categories,
        (c) => translateSeedName('investmentCategories', c.name, t),
        locale,
      ).map((category) => ({
        ...category,
        subcategories: sortByName(
          category.subcategories,
          (s) => translateSeedName('investmentSubcategories', s.name, t),
          locale,
        ),
      })),
    [t, locale],
  )
  return useQuery({
    queryKey: investmentCategoryKeys.list(),
    queryFn: getInvestmentCategories,
    staleTime: STALE_TIME.reference,
    select,
  })
}
