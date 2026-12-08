import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, Skeleton, Stack, Typography } from '@mui/material'
import { useCategories } from '../../api/categories/categoriesQueries'
import { useSpendByCategory } from '../../api/transactions/transactionsQueries'
import { TitledCard } from '../../components/display/TitledCard'
import { UsageBar } from '../../components/display/UsageBar'
import { fadeInSx } from '../../components/feedback/fadeIn'
import { LoadFailedNotice } from '../../components/feedback/LoadFailedNotice'
import { VISUALLY_HIDDEN_SX, WRAP_ANYWHERE } from '../../components/layout/layoutSx'
import { combineLoadState, useQueryState } from '../../hooks/queryState'
import { useDelayedFlag } from '../../hooks/useDelayedFlag'
import { formatMoney } from '../../i18n/format'
import { translateSeedName } from '../../i18n/seedNames'
import { useLocale } from '../../providers/locale/useLocale'
import { currentMonth } from '../../utils/localDate'
import { nameLookup } from '../../utils/nameLookup'

/**
 * "Spend by category" for the current month (F012 spec): the month's total, then expense totals per
 * category, largest first, each with a bar relative to the biggest one. Unlike the budget report it
 * lists every category with spending, budgeted or not.
 */
export function SpendByCategoryWidget() {
  const { t } = useTranslation('dashboard')
  const { locale } = useLocale()
  const spendQuery = useSpendByCategory(currentMonth())
  const spend = spendQuery.data
  const spendState = useQueryState(spendQuery)
  const categoriesQuery = useCategories()
  const categories = categoriesQuery.data
  const categoriesState = useQueryState(categoriesQuery)
  // Names are needed to render a row, so both fetches gate it (no raw ids on screen).
  const state = combineLoadState(categoriesState, spendState)
  const showSkeleton = useDelayedFlag(state.loading)
  const categoryName = useMemo(
    () => nameLookup(categories ?? [], (c) => translateSeedName('categories', c.name, t)),
    [categories, t],
  )

  function body() {
    if (state.loadError) {
      return <LoadFailedNotice message={state.loadError} onRetry={state.reload} />
    }
    if (spend === undefined || categories === undefined) {
      return showSkeleton ? (
        <Box role="status" aria-label={t('spendByCategory.loadingAria')}>
          {[0, 1, 2].map((row) => (
            <Skeleton key={row} variant="text" sx={{ typography: 'body2' }} />
          ))}
        </Box>
      ) : null
    }
    if (spend.lines.length === 0) {
      return (
        <Typography sx={{ color: 'text.secondary' }}>{t('spendByCategory.emptyList')}</Typography>
      )
    }
    const max = Math.max(...spend.lines.map((line) => line.total))
    return (
      <Stack sx={{ gap: 1.75, ...fadeInSx }}>
        {spend.lines.map((line) => {
          const name = categoryName(line.categoryId)
          return (
            <Box key={line.categoryId}>
              <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 1.5, mb: 0.75 }}>
                <Typography variant="body2" sx={WRAP_ANYWHERE}>
                  {name}
                </Typography>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  {formatMoney(line.total, locale)}
                </Typography>
              </Stack>
              <UsageBar
                ratio={max > 0 ? line.total / max : 0}
                height={6}
                aria-label={t('spendByCategory.spendAria', { category: name })}
              />
            </Box>
          )
        })}
      </Stack>
    )
  }

  return (
    <TitledCard
      title={t('sections.spendByCategory')}
      action={
        spend &&
        spend.lines.length > 0 && (
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            <Box component="span" sx={VISUALLY_HIDDEN_SX}>
              {t('spendByCategory.total')}{' '}
            </Box>
            {formatMoney(spend.total, locale)}
          </Typography>
        )
      }
    >
      {body()}
    </TitledCard>
  )
}
