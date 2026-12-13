import { useTranslation } from 'react-i18next'
import { Box, Skeleton, Typography } from '@mui/material'
import { useInvestmentValueTotalSeries } from '../../../../api/investments/products/investmentValueSeriesQueries'
import { CHART_HEIGHT } from '../../../../components/charts/ChartSvg'
import { TitledCard } from '../../../../components/display/TitledCard'
import { fadeInSx } from '../../../../components/feedback/fadeIn'
import { LoadFailedNotice } from '../../../../components/feedback/LoadFailedNotice'
import { VISUALLY_HIDDEN_SX } from '../../../../components/layout/layoutSx'
import { useQueryState } from '../../../../hooks/queryState'
import { useDelayedFlag } from '../../../../hooks/useDelayedFlag'
import { ValueOverTimeChart } from './ValueOverTimeChart'

/**
 * Value (solid) and net cash put in (dashed) over the months of the total series (F046), summed
 * over every product by the backend.
 */
export function InvestmentValueChart() {
  const { t } = useTranslation('investments')
  return (
    <TitledCard
      title={t('valueChart.title')}
      action={
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('valueChart.period')}
        </Typography>
      }
    >
      <ValueChartBody />
    </TitledCard>
  )
}

function ValueChartBody() {
  const { t } = useTranslation('investments')
  const query = useInvestmentValueTotalSeries()
  const points = query.data
  const { loading, loadError, reload } = useQueryState(query)
  const showSkeleton = useDelayedFlag(loading)

  if (loadError) return <LoadFailedNotice message={loadError} onRetry={reload} />
  if (showSkeleton) {
    return (
      <Box role="status" aria-label={t('valueChart.loadingAria')}>
        <Box component="span" sx={VISUALLY_HIDDEN_SX}>
          {t('valueChart.loading')}
        </Box>
        <Skeleton variant="rounded" height={CHART_HEIGHT} />
      </Box>
    )
  }
  if (!points) return null
  if (points.every((p) => p.value === null && p.contributedToDate === 0)) {
    return (
      <Typography sx={{ ...fadeInSx, color: 'text.secondary' }}>{t('valueChart.empty')}</Typography>
    )
  }
  return <ValueOverTimeChart points={points} label={t('valueChart.title')} />
}
