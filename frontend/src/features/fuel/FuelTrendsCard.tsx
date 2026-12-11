import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, Tab, Tabs, useTheme } from '@mui/material'
import type { Theme } from '@mui/material/styles'
import type { Transaction } from '../../api/transactions/transactions'
import { SEGMENTED_TABS_SX } from '../../components/display/cardSx'
import { TitledCard } from '../../components/display/TitledCard'
import { useElementWidth } from '../../hooks/useElementWidth'
import { formatAxisDate, formatDate, formatMoney, formatNumber } from '../../i18n/format'
import { useLocale } from '../../providers/locale/useLocale'
import { fuelTypeLabel } from '../../utils/fuelType'
import { fuelAxisShape } from './fuelDate'
import { FuelTimeSeriesChart, type FuelSeries } from './FuelTimeSeriesChart'

const TABS = ['kmPerLiter', 'spendPerKm', 'pricePerLiter'] as const
type TrendTab = (typeof TABS)[number]

/** One color per fuel type (F024 spec: "price/liter chart shows separate lines per fuel type
 * used"), drawn from the theme's existing palette slots rather than inventing new brand colors. */
function fuelTypeColors(theme: Theme): Record<string, string> {
  return {
    ETANOL: theme.palette.primary.main,
    ETANOL_ADITIVADO: theme.palette.secondary.main,
    GASOLINA: theme.palette.warning.main,
    GASOLINA_ADITIVADA: theme.palette.success.main,
  }
}

/**
 * The vehicle's three per-fill time series (F024) as the tabs of one card (F046): raw points, no
 * date aggregation, one vehicle at a time (ADR 0021).
 */
export function FuelTrendsCard({ history }: { history: Transaction[] }) {
  const { t } = useTranslation('fuel')
  const { locale } = useLocale()
  const theme = useTheme()
  const [tab, setTab] = useState<TrendTab>('kmPerLiter')
  const [ref, width] = useElementWidth<HTMLDivElement>()
  const colors = fuelTypeColors(theme)
  const axisShape = fuelAxisShape(history.map((fill) => fill.date))

  function priceByFuelType(): FuelSeries[] {
    const byType = new Map<string, FuelSeries>()
    for (const fill of history) {
      if (!fill.fuelType || fill.pricePerLiter === null) continue
      if (!byType.has(fill.fuelType)) {
        byType.set(fill.fuelType, {
          label: fuelTypeLabel(fill.fuelType, t),
          color: colors[fill.fuelType] ?? theme.palette.primary.main,
          points: [],
        })
      }
      byType.get(fill.fuelType)!.points.push({ date: fill.date, value: fill.pricePerLiter })
    }
    return [...byType.values()]
  }

  function ratio(label: string, of: (fill: Transaction) => number | null): FuelSeries[] {
    const points = history.flatMap((fill) => {
      const value = of(fill)
      return value === null ? [] : [{ date: fill.date, value }]
    })
    return [{ label, color: theme.palette.primary.main, points }]
  }

  const charts: Record<
    TrendTab,
    { series: FuelSeries[]; label: string; format: (value: number) => string }
  > = {
    kmPerLiter: {
      series: ratio(t('kmPerLiterSeriesLabel'), (fill) => fill.kmPerLiter),
      label: t('kmPerLiterChartLabel'),
      format: (value) => formatNumber(value, locale, 1),
    },
    spendPerKm: {
      series: ratio(t('spendPerKmSeriesLabel'), (fill) => fill.amountPerKm),
      label: t('spendPerKmChartLabel'),
      format: (value) => formatMoney(value, locale),
    },
    pricePerLiter: {
      series: priceByFuelType(),
      label: t('pricePerLiterChartLabel'),
      format: (value) => formatMoney(value, locale),
    },
  }
  const chart = charts[tab]

  return (
    <TitledCard
      title={t('trendsTitle')}
      action={
        <Tabs
          value={tab}
          onChange={(_event, next: TrendTab) => setTab(next)}
          aria-label={t('tabs.aria')}
          sx={SEGMENTED_TABS_SX}
        >
          {TABS.map((value) => (
            <Tab
              key={value}
              value={value}
              label={t(`tabs.${value}`)}
              id={`fuel-tab-${value}`}
              aria-controls="fuel-tabpanel"
              disableRipple
            />
          ))}
        </Tabs>
      }
      sx={{ mb: 2 }}
    >
      <Box ref={ref} role="tabpanel" id="fuel-tabpanel" aria-labelledby={`fuel-tab-${tab}`}>
        <FuelTimeSeriesChart
          series={chart.series}
          label={chart.label}
          formatValue={chart.format}
          formatAxisDate={(date) => formatAxisDate(date, locale, axisShape)}
          formatTooltipDate={(date) => formatDate(date, locale)}
          axisColor={theme.palette.text.secondary}
          gridColor={theme.palette.divider}
          zeroBaseline={false}
          availableWidth={width}
        />
      </Box>
    </TitledCard>
  )
}
