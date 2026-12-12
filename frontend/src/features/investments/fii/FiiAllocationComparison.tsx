import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { Box, Skeleton, Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material'
import type {
  FiiAllocationComparisonRow,
  FiiAllocationGroupBy,
} from '../../../api/investments/fii/fiiAllocation'
import { useFiiAllocationComparison } from '../../../api/investments/fii/fiiAllocationQueries'
import { SEGMENTED_SX } from '../../../components/display/cardSx'
import { TitledCard } from '../../../components/display/TitledCard'
import { fadeInSx } from '../../../components/feedback/fadeIn'
import { LoadFailedNotice } from '../../../components/feedback/LoadFailedNotice'
import { VISUALLY_HIDDEN_SX, WRAP_ANYWHERE } from '../../../components/layout/layoutSx'
import { useQueryState } from '../../../hooks/queryState'
import { useDelayedFlag } from '../../../hooks/useDelayedFlag'
import { formatNumber } from '../../../i18n/format'
import { translateSeedName } from '../../../i18n/seedNames'
import { useLocale, type Locale } from '../../../providers/locale/useLocale'
import { compareNames } from '../../../utils/sortByName'

/** What the body holds while loading and when empty, so the content below stays put. */
const BODY_MIN_HEIGHT = 160

/** `+13.5`, `−15.0`, `0.0`: the sign of the backend's figure, which this only formats. */
function signed(value: number, locale: Locale): string {
  const sign = value > 0 ? '+' : value < 0 ? '−' : ''
  return `${sign}${formatNumber(Math.abs(value), locale, 1)}`
}

/** The name on screen: a segment row carries a seeded name, and its null key is the unsegmented bucket. */
function rowLabel(
  row: FiiAllocationComparisonRow,
  groupBy: FiiAllocationGroupBy,
  t: TFunction<'fii'>,
): string {
  if (groupBy !== 'SEGMENT') return row.label
  return row.key === null
    ? t('comparison.noSegment')
    : translateSeedName('investmentSegments', row.label, t)
}

/**
 * Actual against planned FII allocation (F046): per segment or ticker, an actual bar (filled) over
 * a planned one (outlined) and the difference in percentage points, all as the backend computes
 * them (ADR 0038). The shares themselves are each bar's accessible name and tooltip.
 */
export function FiiAllocationComparison({ month }: { month: string }) {
  const { t } = useTranslation('fii')
  const [groupBy, setGroupBy] = useState<FiiAllocationGroupBy>('SEGMENT')

  return (
    <TitledCard
      title={t('comparison.title')}
      action={
        <ToggleButtonGroup
          size="small"
          exclusive
          value={groupBy}
          aria-label={t('comparison.groupAria')}
          onChange={(_event, next: FiiAllocationGroupBy | null) => {
            if (next) setGroupBy(next)
          }}
          sx={SEGMENTED_SX}
        >
          <ToggleButton value="SEGMENT">{t('comparison.segment')}</ToggleButton>
          <ToggleButton value="TICKER">{t('comparison.ticker')}</ToggleButton>
        </ToggleButtonGroup>
      }
    >
      <ComparisonBody groupBy={groupBy} month={month} />
    </TitledCard>
  )
}

function ComparisonBody({ groupBy, month }: { groupBy: FiiAllocationGroupBy; month: string }) {
  const { t } = useTranslation('fii')
  const query = useFiiAllocationComparison(groupBy, month)
  const { locale } = useLocale()
  const { loading, loadError, reload } = useQueryState(query)
  const showSkeleton = useDelayedFlag(loading)
  // The backend ranks by share and breaks a tie on the stored name: break it on the one on screen.
  const rows = useMemo(() => {
    const compare = compareNames(locale)
    return query.data
      ?.map((row) => ({ row, label: rowLabel(row, groupBy, t) }))
      .sort((a, b) => b.row.actualPercent - a.row.actualPercent || compare(a.label, b.label))
  }, [query.data, groupBy, locale, t])

  if (loadError) return <LoadFailedNotice message={loadError} onRetry={reload} />
  if (showSkeleton) {
    return (
      <Box role="status" aria-label={t('comparison.loadingAria')}>
        <Box component="span" sx={VISUALLY_HIDDEN_SX}>
          {t('comparison.loading')}
        </Box>
        <Skeleton variant="rounded" height={BODY_MIN_HEIGHT} />
      </Box>
    )
  }
  // Before the delayed skeleton shows, the space is already held.
  if (!rows) return <Box sx={{ minHeight: BODY_MIN_HEIGHT }} />
  if (rows.length === 0) {
    return (
      <Stack
        sx={{
          ...fadeInSx,
          minHeight: BODY_MIN_HEIGHT,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Typography sx={{ color: 'text.secondary', textAlign: 'center' }}>
          {t('comparison.empty')}
        </Typography>
      </Stack>
    )
  }

  return (
    <Box sx={fadeInSx}>
      <Stack direction="row" aria-hidden="true" sx={{ gap: 2, mb: 1.5 }}>
        <Legend label={t('comparison.actual')} />
        <Legend label={t('comparison.planned')} planned />
      </Stack>
      <Stack
        component="ul"
        aria-label={t('comparison.aria')}
        sx={{ listStyle: 'none', m: 0, p: 0, gap: 1.5 }}
      >
        {rows.map(({ row, label }) => (
          <ComparisonRow key={row.key ?? 'none'} row={row} label={label} />
        ))}
      </Stack>
      <Typography variant="caption" sx={{ display: 'block', mt: 1.5, color: 'text.secondary' }}>
        {t('comparison.footnote')}
      </Typography>
    </Box>
  )
}

function ComparisonRow({ row, label }: { row: FiiAllocationComparisonRow; label: string }) {
  const { t } = useTranslation('fii')
  const { locale } = useLocale()
  const percent = (value: number) => formatNumber(value, locale, 1)
  return (
    // On a phone the name and the difference share a line and the bars take the next one.
    <Box
      component="li"
      sx={{
        display: 'grid',
        alignItems: 'center',
        columnGap: 2,
        rowGap: 0.75,
        gridTemplateColumns: { xs: 'minmax(0, 1fr) auto', sm: '150px minmax(0, 1fr) 90px' },
        gridTemplateAreas: { xs: '"name difference" "bars bars"', sm: '"name bars difference"' },
      }}
    >
      <Typography
        data-label
        variant="body2"
        sx={{ gridArea: 'name', fontWeight: 600, ...WRAP_ANYWHERE }}
      >
        {label}
      </Typography>
      <Stack sx={{ gridArea: 'bars', gap: 0.5, minWidth: 0 }}>
        <Bar
          percent={row.actualPercent}
          label={t('comparison.actualBar', { percent: percent(row.actualPercent) })}
        />
        <Bar
          planned
          percent={row.plannedPercent}
          label={t('comparison.plannedBar', { percent: percent(row.plannedPercent) })}
        />
      </Stack>
      <Typography
        data-difference
        variant="body2"
        sx={{ gridArea: 'difference', fontWeight: 600, textAlign: 'right', whiteSpace: 'nowrap' }}
      >
        {t('comparison.difference', { value: signed(row.differencePoints, locale) })}
      </Typography>
    </Box>
  )
}

/** One share of 100% as a bar: filled for actual, outlined for planned. */
function Bar({ percent, label, planned }: { percent: number; label: string; planned?: boolean }) {
  return (
    <Box
      role="img"
      aria-label={label}
      title={label}
      sx={{ height: 10, borderRadius: 99, bgcolor: planned ? 'transparent' : 'raised' }}
    >
      <Box
        sx={{
          height: '100%',
          width: `${Math.min(100, Math.max(0, percent))}%`,
          borderRadius: 99,
          boxSizing: 'border-box',
          ...(planned
            ? { border: '1.5px solid', borderColor: percent > 0 ? 'text.secondary' : 'transparent' }
            : { bgcolor: 'primary.main' }),
        }}
      />
    </Box>
  )
}

function Legend({ label, planned }: { label: string; planned?: boolean }) {
  return (
    <Typography variant="caption" sx={{ color: 'text.secondary' }}>
      <Box
        component="span"
        sx={{
          display: 'inline-block',
          width: 10,
          height: 10,
          mr: 0.75,
          borderRadius: '3px',
          ...(planned
            ? { border: '1.5px solid', borderColor: 'text.secondary' }
            : { bgcolor: 'primary.main' }),
        }}
      />
      {label}
    </Typography>
  )
}
