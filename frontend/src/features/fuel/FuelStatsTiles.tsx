import { useTranslation } from 'react-i18next'
import { Box } from '@mui/material'
import { useFuelStats } from '../../api/vehicles/vehiclesQueries'
import { StatTile } from '../../components/display/StatTile'
import { LoadFailedNotice } from '../../components/feedback/LoadFailedNotice'
import { useQueryState } from '../../hooks/queryState'
import { formatDate, formatMoney, formatNumber } from '../../i18n/format'
import { useLocale } from '../../providers/locale/useLocale'
import { fuelTypeLabel } from '../../utils/fuelType'
import { FUEL_DATE_OPTIONS } from './fuelDate'

/**
 * A vehicle's four statistics (PRD S6.11, F046), all computed by the backend (ADR 0038). A figure
 * with nothing behind it, or not loaded yet, is a dash, never a zero.
 */
export function FuelStatsTiles({ vehicleId }: { vehicleId: string | null }) {
  const { t } = useTranslation('fuel')
  const { locale } = useLocale()
  const query = useFuelStats(vehicleId)
  const stats = query.data
  const { loadError, reload } = useQueryState(query)

  if (loadError) return <LoadFailedNotice message={loadError} onRetry={reload} />

  const money = (value: number | null | undefined) =>
    value === null || value === undefined ? '—' : formatMoney(value, locale)
  const lastFill = stats?.lastFill

  return (
    <Box
      component="section"
      aria-label={t('stats.aria')}
      sx={{
        display: 'grid',
        gap: { xs: 1.5, sm: 2 },
        gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(4, minmax(0, 1fr))' },
        mb: 2,
      }}
    >
      <StatTile
        label={t('stats.kmPerLiter')}
        value={
          stats?.avgKmPerLiterLast3Fills == null
            ? '—'
            : formatNumber(stats.avgKmPerLiterLast3Fills, locale, 2)
        }
        note={t('stats.kmPerLiterNote')}
      />
      <StatTile
        label={t('stats.spendPerKm')}
        value={money(stats?.spendPerKmLast90Days)}
        note={t('stats.spendPerKmNote')}
      />
      <StatTile
        label={t('stats.lastPrice')}
        value={lastFill ? formatNumber(lastFill.pricePerLiter, locale, 3) : '—'}
        note={
          lastFill
            ? `${fuelTypeLabel(lastFill.fuelType, t)} · ${formatDate(lastFill.date, locale, FUEL_DATE_OPTIONS)}`
            : undefined
        }
      />
      <StatTile
        label={t('stats.spentThisYear')}
        value={money(stats?.spentThisYear)}
        note={stats ? t('stats.fillUps', { count: stats.fillUpsThisYear }) : undefined}
      />
    </Box>
  )
}
