import { useTranslation } from 'react-i18next'
import { Box, Stack, Typography } from '@mui/material'
import { ChartSvg, YGrid } from '../../components/charts/ChartSvg'
import { createDayScale, createYScale, fitChartSize } from '../../components/charts/chartMath'

const MARGIN = { top: 16, right: 16, bottom: 32, left: 64 }
const X_LABELS = 4
/** Room for a short date between two label anchors, counting the end labels' inward anchoring. */
const MIN_LABEL_GAP = 72

export interface FuelSeriesPoint {
  date: string
  value: number
  /** Extra context for the point's tooltip (e.g. the transaction's description). */
  tooltip?: string
}

export interface FuelSeries {
  label: string
  color: string
  points: FuelSeriesPoint[]
}

interface FuelTimeSeriesChartProps {
  series: FuelSeries[]
  /** Accessible name of the chart. */
  label: string
  /** How a raw value is formatted for the axis/tooltip (e.g. 2 decimals for money, 3 for L/km).
   * No locale-unaware default (F033/ADR 0027): every caller passes its own, already-locale-aware
   * formatter (`formatMoney`/`formatNumber` from `src/i18n/format.ts`), since this component has
   * no `locale` of its own to fall back on. */
  formatValue: (value: number) => string
  /** How a point's `YYYY-MM-DD` date reads on the axis. */
  formatAxisDate?: (date: string) => string
  /** How it reads in the point's tooltip. */
  formatTooltipDate?: (date: string) => string
  /** Shown when every series has no points. */
  emptyMessage?: string
  /** Axis label/gridline colors - the caller passes its theme's `text.secondary`/`divider` (same
   * convention as `NetWorthTrendChart`/`ValueSeriesChart`). */
  axisColor: string
  gridColor: string
  /** Forces 0 into the axis range (default `true`). A ratio series that is never negative (km/L,
   * spend/km, price/liter) sets this `false` so the axis tracks its actual range instead of always
   * including a baseline it can never reach, which otherwise flattens its real variation. */
  zeroBaseline?: boolean
  /** The measured width of the container (`useElementWidth`); `null` keeps the fixed frame. */
  availableWidth?: number | null
}

/**
 * A generic per-fill time-series line chart (F024 spec's Fuel page): raw points over time, no
 * date aggregation - one line per {@link FuelSeries}, with a legend when there's more than one
 * (the price/liter-by-fuel-type chart; km/L and spend/km each pass a single series). Hand-drawn
 * SVG, no chart dependency, same shape as `NetWorthTrendChart`/`ValueSeriesChart`.
 */
export function FuelTimeSeriesChart({
  series,
  label,
  formatValue,
  formatAxisDate = (date) => date,
  formatTooltipDate = (date) => date,
  emptyMessage,
  axisColor,
  gridColor,
  zeroBaseline = true,
  availableWidth = null,
}: FuelTimeSeriesChartProps) {
  const { t } = useTranslation('fuel')
  const resolvedEmptyMessage = emptyMessage ?? t('chart.defaultEmptyMessage')
  const nonEmptySeries = series.filter((s) => s.points.length > 0)
  const allPoints = nonEmptySeries.flatMap((s) => s.points)

  if (allPoints.length === 0) {
    return <Typography sx={{ color: 'text.secondary' }}>{resolvedEmptyMessage}</Typography>
  }

  const { width, height } = fitChartSize(availableWidth)
  const values = allPoints.map((p) => p.value)
  const baseline = zeroBaseline ? [0] : []
  const max = Math.max(...baseline, ...values)
  const min = Math.min(...baseline, ...values)
  const { ticks, y } = createYScale({ min, max, height, margin: MARGIN })

  const sortedAllDates = [...new Set(allPoints.map((p) => p.date))].sort()
  const x = createDayScale(
    sortedAllDates[0],
    sortedAllDates[sortedAllDates.length - 1],
    MARGIN.left,
    width - MARGIN.left - MARGIN.right,
  )
  const lastDate = sortedAllDates[sortedAllDates.length - 1]
  // About `X_LABELS` of them on a wide chart, never closer than a date's own width.
  const gap = Math.max(MIN_LABEL_GAP, (width - MARGIN.left - MARGIN.right) / X_LABELS)
  // The first and last dates always show; one between shows only where it has room.
  const labelDates = [sortedAllDates[0]]
  for (const date of sortedAllDates) {
    const previous = labelDates[labelDates.length - 1]
    if (x(date) - x(previous) >= gap && x(lastDate) - x(date) >= gap) labelDates.push(date)
  }
  if (lastDate !== labelDates[0]) labelDates.push(lastDate)

  return (
    <Box>
      <ChartSvg label={label} width={width} height={height} fillWidth>
        <YGrid
          ticks={ticks}
          width={width}
          y={y}
          marginLeft={MARGIN.left}
          marginRight={MARGIN.right}
          gridColor={gridColor}
          axisColor={axisColor}
          formatTick={formatValue}
        />
        {labelDates.map((date) => (
          <text
            key={date}
            x={x(date)}
            y={height - MARGIN.bottom + 18}
            textAnchor={
              sortedAllDates.length === 1
                ? 'middle'
                : date === sortedAllDates[0]
                  ? 'start'
                  : date === lastDate
                    ? 'end'
                    : 'middle'
            }
            fontSize="11"
            fill={axisColor}
          >
            {formatAxisDate(date)}
          </text>
        ))}
        {nonEmptySeries.map((s) => {
          const sorted = [...s.points].sort((a, b) => (a.date < b.date ? -1 : 1))
          const path = sorted
            .map((p, index) => `${index === 0 ? 'M' : 'L'}${x(p.date)},${y(p.value)}`)
            .join(' ')
          return (
            <g key={s.label}>
              <path d={path} fill="none" stroke={s.color} strokeWidth={2} />
              {sorted.map((p, index) => (
                <circle
                  key={`${s.label}-${p.date}-${index}`}
                  cx={x(p.date)}
                  cy={y(p.value)}
                  r={3.5}
                  fill={s.color}
                >
                  <title>
                    {`${formatTooltipDate(p.date)}: ${formatValue(p.value)}${p.tooltip ? ` (${p.tooltip})` : ''}`}
                  </title>
                </circle>
              ))}
            </g>
          )
        })}
      </ChartSvg>
      {series.length > 1 && (
        <Stack direction="row" sx={{ gap: 3, mt: 1, flexWrap: 'wrap' }} aria-hidden="true">
          {series.map((s) => (
            <Typography key={s.label} variant="caption" sx={{ color: s.color }}>
              &#9679; {s.label}
            </Typography>
          ))}
        </Stack>
      )}
    </Box>
  )
}
