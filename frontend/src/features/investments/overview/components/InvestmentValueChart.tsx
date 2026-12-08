import { useTranslation } from 'react-i18next'
import { Box, Skeleton, Stack, Typography, useTheme } from '@mui/material'
import type { TotalSeriesPoint } from '../../../../api/investments/products/investmentValueSeries'
import { useInvestmentValueTotalSeries } from '../../../../api/investments/products/investmentValueSeriesQueries'
import { CHART_HEIGHT, ChartSvg, YGrid } from '../../../../components/charts/ChartSvg'
import { createYScale, fitChartSize } from '../../../../components/charts/chartMath'
import { TitledCard } from '../../../../components/display/TitledCard'
import { fadeInSx } from '../../../../components/feedback/fadeIn'
import { LoadFailedNotice } from '../../../../components/feedback/LoadFailedNotice'
import { VISUALLY_HIDDEN_SX } from '../../../../components/layout/layoutSx'
import { useQueryState } from '../../../../hooks/queryState'
import { useDelayedFlag } from '../../../../hooks/useDelayedFlag'
import { useElementWidth } from '../../../../hooks/useElementWidth'
import { formatCompactNumber, formatMoney, formatMonth } from '../../../../i18n/format'
import { useLocale } from '../../../../providers/locale/useLocale'

const MARGIN = { top: 12, right: 20, bottom: 28, left: 56 }
const CONTRIBUTED_DASH = '6 5'

/**
 * Value (solid) and net cash put in (dashed) over the months of the total series (F046), summed
 * over every product by the backend. A month before the first snapshot has no value point.
 * Hand-drawn SVG, filling its card (`docs/conventions/frontend-charts.md`).
 */
export function InvestmentValueChart() {
  const { t } = useTranslation('investments')
  const [ref, width] = useElementWidth<HTMLDivElement>()
  return (
    <TitledCard
      title={t('valueChart.title')}
      action={
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('valueChart.period')}
        </Typography>
      }
    >
      <Box ref={ref}>
        <ValueChartBody availableWidth={width} />
      </Box>
    </TitledCard>
  )
}

function ValueChartBody({ availableWidth }: { availableWidth: number | null }) {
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
  return <Lines points={points} availableWidth={availableWidth} />
}

function Lines({
  points,
  availableWidth,
}: {
  points: TotalSeriesPoint[]
  availableWidth: number | null
}) {
  const { t } = useTranslation('investments')
  const { locale } = useLocale()
  const theme = useTheme()
  const { width, height } = fitChartSize(availableWidth)
  const valued = points.flatMap((p) => (p.value === null ? [] : [{ ...p, value: p.value }]))
  const all = [...valued.map((p) => p.value), ...points.map((p) => p.contributedToDate)]
  const { ticks, y } = createYScale({
    min: Math.min(0, ...all),
    max: Math.max(0, ...all),
    height,
    margin: MARGIN,
  })
  const innerWidth = width - MARGIN.left - MARGIN.right
  // Months are evenly spaced; a single one sits in the middle.
  const x = (month: string) =>
    MARGIN.left +
    (points.length === 1
      ? innerWidth / 2
      : (points.findIndex((p) => p.month === month) / (points.length - 1)) * innerWidth)
  const path = (series: { month: string; at: number }[]) =>
    series.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.month)},${y(p.at)}`).join(' ')
  const money = (value: number | null) => (value === null ? '—' : formatMoney(value, locale))
  const valueColor = theme.palette.primary.main
  const contributedColor = theme.palette.gold

  return (
    <Box sx={fadeInSx}>
      <ChartSvg
        label={t('valueChart.title')}
        width={width}
        height={height}
        fillWidth={availableWidth !== null}
      >
        <YGrid
          ticks={ticks}
          width={width}
          y={y}
          marginLeft={MARGIN.left}
          marginRight={MARGIN.right}
          gridColor={theme.palette.divider}
          axisColor={theme.palette.text.secondary}
          formatTick={(tick) => formatCompactNumber(tick, locale)}
        />
        {points.map((p) => (
          <text
            key={p.month}
            x={x(p.month)}
            y={height - MARGIN.bottom + 18}
            textAnchor="middle"
            fontSize="11"
            fill={theme.palette.text.secondary}
          >
            {formatMonth(p.month, locale, { month: 'short' })}
          </text>
        ))}
        <path
          data-line="contributed"
          d={path(points.map((p) => ({ month: p.month, at: p.contributedToDate })))}
          fill="none"
          stroke={contributedColor}
          strokeWidth={2}
          strokeDasharray={CONTRIBUTED_DASH}
        />
        <path
          data-line="value"
          d={path(valued.map((p) => ({ month: p.month, at: p.value })))}
          fill="none"
          stroke={valueColor}
          strokeWidth={2.5}
        />
        {valued.map((p) => (
          <circle key={p.month} cx={x(p.month)} cy={y(p.value)} r={3} fill={valueColor} />
        ))}
        {/* One hover target per month, over both lines. */}
        {points.map((p) => (
          <rect
            key={p.month}
            x={x(p.month) - innerWidth / points.length / 2}
            y={MARGIN.top}
            width={innerWidth / points.length}
            height={height - MARGIN.top - MARGIN.bottom}
            fill="transparent"
          >
            <title>
              {t('valueChart.tooltip', {
                month: formatMonth(p.month, locale, { month: 'short', year: 'numeric' }),
                value: money(p.value),
                contributed: money(p.contributedToDate),
              })}
            </title>
          </rect>
        ))}
      </ChartSvg>
      <Stack direction="row" sx={{ flexWrap: 'wrap', columnGap: 2, rowGap: 0.5, mt: 1 }}>
        <LegendItem color={valueColor} label={t('valueChart.value')} />
        <LegendItem color={contributedColor} label={t('valueChart.contributed')} dashed />
      </Stack>
    </Box>
  )
}

function LegendItem({ color, label, dashed }: { color: string; label: string; dashed?: boolean }) {
  return (
    <Typography variant="caption" sx={{ color: 'text.secondary' }}>
      <Box
        component="span"
        aria-hidden="true"
        sx={{
          display: 'inline-block',
          width: 18,
          mr: 0.75,
          verticalAlign: 'middle',
          borderTopWidth: 3,
          borderTopStyle: dashed ? 'dashed' : 'solid',
          borderTopColor: color,
        }}
      />
      {label}
    </Typography>
  )
}
