import { Box, Stack, Typography, useTheme } from '@mui/material'
import { useTranslation } from 'react-i18next'
import { ChartSvg, YGrid } from '../../../../components/charts/ChartSvg'
import { createYScale, fitChartSize } from '../../../../components/charts/chartMath'
import { fadeInSx } from '../../../../components/feedback/fadeIn'
import { useElementWidth } from '../../../../hooks/useElementWidth'
import {
  formatAxisDate,
  formatCompactNumber,
  formatMoney,
  formatMonthYear,
} from '../../../../i18n/format'
import { useLocale } from '../../../../providers/locale/useLocale'

const MARGIN = { top: 12, right: 20, bottom: 28, left: 56 }
const CONTRIBUTED_DASH = '6 5'
/** The room a month name needs, so neighbours never run together on a phone. */
const MONTH_LABEL_ROOM = 32

/** One month of either series: the total's, or one product's. */
export interface ValueOverTimePoint {
  month: string
  value: number | null
  contributedToDate: number
}

interface ValueOverTimeChartProps {
  points: ValueOverTimePoint[]
  /** Accessible name of the chart. */
  label: string
}

/**
 * Value (solid) and net cash put in (dashed) over the months of a value series (F046), filling its
 * container: the Investments page's total and one product's page (F049). A month before the first
 * snapshot has no value point. Hand-drawn SVG (`docs/conventions/frontend-charts.md`).
 */
export function ValueOverTimeChart({ points, label }: ValueOverTimeChartProps) {
  const [ref, width] = useElementWidth<HTMLDivElement>()
  return (
    <Box ref={ref}>
      <Lines points={points} label={label} availableWidth={width} />
    </Box>
  )
}

function Lines({
  points,
  label,
  availableWidth,
}: ValueOverTimeChartProps & { availableWidth: number | null }) {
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
  // Counted from the latest month, which is always labelled.
  const spacing = innerWidth / Math.max(1, points.length - 1)
  const labelEvery = Math.ceil(MONTH_LABEL_ROOM / spacing)
  const labelled = points.filter((_, i) => (points.length - 1 - i) % labelEvery === 0)
  const money = (value: number | null) => (value === null ? '—' : formatMoney(value, locale))
  const valueColor = theme.palette.primary.main
  const contributedColor = theme.palette.gold

  return (
    <Box sx={fadeInSx}>
      <ChartSvg label={label} width={width} height={height} fillWidth>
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
        {labelled.map((p) => (
          <text
            key={p.month}
            x={x(p.month)}
            y={height - MARGIN.bottom + 18}
            textAnchor="middle"
            fontSize="11"
            fill={theme.palette.text.secondary}
          >
            {formatAxisDate(p.month, locale, 'month')}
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
                month: formatMonthYear(p.month, locale),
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
