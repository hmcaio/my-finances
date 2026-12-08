import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import {
  Box,
  Skeleton,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  useTheme,
  type SxProps,
  type Theme,
} from '@mui/material'
import type { NetWorthGranularity, NetWorthPoint } from '../../api/netWorth/netWorth'
import { useNetWorthTrend } from '../../api/netWorth/netWorthQueries'
import { CHART_HEIGHT, ChartSvg, YGrid } from '../../components/charts/ChartSvg'
import { createDayScale, createYScale, fitChartSize } from '../../components/charts/chartMath'
import { SEGMENTED_SX } from '../../components/display/cardSx'
import { TitledCard } from '../../components/display/TitledCard'
import { VISUALLY_HIDDEN_SX } from '../../components/layout/layoutSx'
import { fadeInSx } from '../../components/feedback/fadeIn'
import { LoadFailedNotice } from '../../components/feedback/LoadFailedNotice'
import { useQueryState } from '../../hooks/queryState'
import { useDelayedFlag } from '../../hooks/useDelayedFlag'
import { useElementWidth } from '../../hooks/useElementWidth'
import { useLocale, type Locale } from '../../providers/locale/useLocale'
import { formatCompactNumber, formatDate, formatMoney } from '../../i18n/format'

const MARGIN = { top: 16, right: 16, bottom: 32, left: 72 }
const X_LABELS = 4

/** The x-axis label of a point: its month for the monthly series, month and day otherwise. */
function dateLabel(date: string, granularity: NetWorthGranularity, locale: Locale): string {
  const [year, month, day] = date.split('-').map(Number)
  return formatDate(
    new Date(year, month - 1, day),
    locale,
    granularity === 'MONTH' ? { month: 'short' } : { month: 'short', day: 'numeric' },
  )
}

/**
 * The net worth line over time (F010 spec, PRD S5.9) with a monthly / per-change toggle. Monthly
 * points are month-ends (the current month at today) joined by straight segments; change-date
 * points are drawn as a step line, since net worth holds its value until the next change. Points
 * are placed proportionally to their dates, so an inflection sits where the transaction, transfer
 * or snapshot really is. A prop-less widget that fetches its own data on mount (`docs/conventions/frontend-data-loading.md`,
 * embedded widgets), so F012's dashboard can drop it in. The
 * assets / investments / liabilities split is in each point's tooltip and the latest one below the
 * chart. Drawn as its own card (F045), the toggle in the title row. Hand-drawn SVG, no chart
 * dependency.
 *
 * The chart fills the width it is given (F040): it measures its container and draws at that width
 * (`fitChartSize`, a 1:1 viewBox, so text and strokes keep their size) instead of scaling a fixed
 * 640 wide frame, which on the dashboard's two-column card left it short and capped at 640. The
 * measured box is a wrapper mounted before the data loads; where the width cannot be measured the
 * default frame is used.
 */
export function NetWorthTrendChart({ sx }: { sx?: SxProps<Theme> }) {
  const { t } = useTranslation('netWorth')
  const [ref, width] = useElementWidth<HTMLDivElement>()
  const [granularity, setGranularity] = useState<NetWorthGranularity>('MONTH')

  return (
    <TitledCard
      title={t('title')}
      sx={sx}
      action={
        <ToggleButtonGroup
          size="small"
          exclusive
          value={granularity}
          aria-label={t('granularityAria')}
          onChange={(_event, next: NetWorthGranularity | null) => {
            if (next) setGranularity(next)
          }}
          sx={SEGMENTED_SX}
        >
          <ToggleButton value="MONTH">{t('monthlyOption')}</ToggleButton>
          <ToggleButton value="CHANGE_DATE">{t('everyChangeOption')}</ToggleButton>
        </ToggleButtonGroup>
      }
    >
      <Box ref={ref}>
        <NetWorthTrend granularity={granularity} availableWidth={width} />
      </Box>
    </TitledCard>
  )
}

function NetWorthTrend({
  granularity,
  availableWidth,
}: {
  granularity: NetWorthGranularity
  availableWidth: number | null
}) {
  const { t } = useTranslation('netWorth')
  const { locale } = useLocale()
  const theme = useTheme()
  const trendQuery = useNetWorthTrend({ granularity })
  const points = trendQuery.data
  const { loading, loadError, reload } = useQueryState(trendQuery)
  const showSkeleton = useDelayedFlag(loading)

  if (loadError) return <LoadFailedNotice message={loadError} onRetry={reload} />
  if (showSkeleton) {
    return (
      <Box role="status" aria-label={t('loadingAria')}>
        <Box component="span" sx={VISUALLY_HIDDEN_SX}>
          {t('loading')}
        </Box>
        <Skeleton variant="rounded" height={CHART_HEIGHT} />
      </Box>
    )
  }
  if (!points) return null

  return (
    <Box sx={fadeInSx}>
      {points.length === 0 ? (
        <Typography sx={{ color: 'text.secondary' }}>{t('emptyMessage')}</Typography>
      ) : (
        <Chart
          points={points}
          granularity={granularity}
          availableWidth={availableWidth}
          lineColor={theme.palette.primary.main}
          surfaceColor={theme.palette.background.paper}
          axisColor={theme.palette.text.secondary}
          gridColor={theme.palette.divider}
          t={t}
          locale={locale}
        />
      )}
    </Box>
  )
}

interface ChartProps {
  points: NetWorthPoint[]
  granularity: NetWorthGranularity
  /** The container's measured width, or `null` to use the default frame. */
  availableWidth: number | null
  lineColor: string
  surfaceColor: string
  axisColor: string
  gridColor: string
  t: TFunction<'netWorth'>
  locale: Locale
}

function Chart({
  points,
  granularity,
  availableWidth,
  lineColor,
  surfaceColor,
  axisColor,
  gridColor,
  t,
  locale,
}: ChartProps) {
  const gradientId = useId()
  const { width: chartWidth, height: chartHeight } = fitChartSize(availableWidth)
  const latest = points[points.length - 1]
  const values = points.map((p) => p.netWorth)
  const max = Math.max(0, ...values)
  const min = Math.min(0, ...values)
  const { ticks, y } = createYScale({ min, max, height: chartHeight, margin: MARGIN })
  // A single point (or several on one day) sits in the middle.
  const x = createDayScale(
    points[0].date,
    points[points.length - 1].date,
    MARGIN.left,
    chartWidth - MARGIN.left - MARGIN.right,
  )

  const labelIndexes = [
    ...new Set(
      Array.from({ length: Math.min(X_LABELS, points.length) }, (_, i) =>
        points.length === 1 ? 0 : Math.round((i * (points.length - 1)) / (X_LABELS - 1)),
      ),
    ),
  ]

  // Step line for change dates (value holds until the next change), straight segments for months.
  const path = points
    .map((p, index) => {
      if (index === 0) return `M${x(p.date)},${y(p.netWorth)}`
      if (granularity === 'CHANGE_DATE') {
        return `L${x(p.date)},${y(points[index - 1].netWorth)} L${x(p.date)},${y(p.netWorth)}`
      }
      return `L${x(p.date)},${y(p.netWorth)}`
    })
    .join(' ')

  return (
    <Box>
      <ChartSvg
        label={granularity === 'MONTH' ? t('chartAriaMonth') : t('chartAriaChange')}
        width={chartWidth}
        height={chartHeight}
        fillWidth={availableWidth !== null}
      >
        <YGrid
          ticks={ticks}
          width={chartWidth}
          y={y}
          marginLeft={MARGIN.left}
          marginRight={MARGIN.right}
          gridColor={gridColor}
          axisColor={axisColor}
          formatTick={(tick) => formatCompactNumber(tick, locale)}
        />
        {labelIndexes.map((index) => (
          <text
            key={points[index].date}
            x={x(points[index].date)}
            y={chartHeight - MARGIN.bottom + 18}
            textAnchor={
              points.length === 1
                ? 'middle'
                : index === 0
                  ? 'start'
                  : index === points.length - 1
                    ? 'end'
                    : 'middle'
            }
            fontSize="11"
            fill={axisColor}
          >
            {dateLabel(points[index].date, granularity, locale)}
          </text>
        ))}
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={lineColor} stopOpacity={0.28} />
            <stop offset="1" stopColor={lineColor} stopOpacity={0} />
          </linearGradient>
        </defs>
        <path
          data-area
          d={`${path} L${x(latest.date)},${chartHeight - MARGIN.bottom} L${x(points[0].date)},${chartHeight - MARGIN.bottom} Z`}
          fill={`url(#${gradientId})`}
        />
        <path data-line d={path} fill="none" stroke={lineColor} strokeWidth={2.5} />
        {/* One hover target per point for its tooltip; only the latest one is drawn. */}
        {points.map((p) => (
          <circle
            key={p.date}
            cx={x(p.date)}
            cy={y(p.netWorth)}
            r={5}
            fill={p === latest ? surfaceColor : 'transparent'}
            stroke={p === latest ? lineColor : 'none'}
            strokeWidth={2.5}
          >
            <title>
              {t('tooltip', {
                date: p.date,
                netWorth: formatMoney(p.netWorth, locale),
                assets: formatMoney(p.assets, locale),
                investments: formatMoney(p.investments, locale),
                liabilities: formatMoney(p.liabilities, locale),
              })}
            </title>
          </circle>
        ))}
      </ChartSvg>
      <Stack direction="row" sx={{ flexWrap: 'wrap', columnGap: 3, rowGap: 1, mt: 1 }}>
        {(['assets', 'investments', 'liabilities'] as const).map((part) => (
          <Typography key={part} variant="body2" sx={{ color: 'text.secondary' }}>
            {t(`legend.${part}`)}{' '}
            <Box
              component="strong"
              sx={{ color: part === 'liabilities' ? 'error.main' : 'text.primary' }}
            >
              {formatMoney(latest[part], locale)}
            </Box>
          </Typography>
        ))}
      </Stack>
    </Box>
  )
}
