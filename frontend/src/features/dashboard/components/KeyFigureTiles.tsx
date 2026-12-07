import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link as RouterLink } from 'react-router-dom'
import { Box, Paper, Stack, Typography, type SxProps, type Theme } from '@mui/material'
import type { NetWorthChange } from '../../../api/netWorth/netWorth'
import { useLedgerSummary } from '../../../api/ledger/ledgerQueries'
import { useNetWorth } from '../../../api/netWorth/netWorthQueries'
import { usePendingRecurringOccurrences } from '../../../api/recurringTemplates/recurringTemplatesQueries'
import { FIGURE_SX, OVERLINE_SX } from '../../../components/display/figureSx'
import { LoadFailedNotice } from '../../../components/feedback/LoadFailedNotice'
import { WRAP_ANYWHERE } from '../../../components/layout/layoutSx'
import { combineLoadState, useQueryState } from '../../../hooks/queryState'
import { formatMoney, formatMonth, formatNumber, formatSignedMoney } from '../../../i18n/format'
import { useLocale } from '../../../providers/locale/useLocale'
import { currentMonth, monthRange } from '../../../utils/localDate'

/** The net worth tile is the brand's own gradient in both colour modes. */
const HERO_SX = {
  gridColumn: { xs: '1 / -1', sm: 'auto' },
  background: 'linear-gradient(135deg, #0F766E, #115E59)',
  borderColor: 'transparent',
  color: '#FFFFFF',
  '--tile-muted': '#CCFBF1',
} as const

/**
 * The dashboard's headline figures (F045): net worth and its change since last month, the current
 * month's income, expense and net, and what waits to be confirmed. Every figure but the count is
 * the backend's (ADR 0038). A figure not loaded reads as a dash.
 */
export function KeyFigureTiles() {
  const { t } = useTranslation(['dashboard', 'common'])
  const { locale } = useLocale()
  const month = currentMonth()
  const { from, to } = monthRange(month)
  const netWorthQuery = useNetWorth()
  const netWorth = netWorthQuery.data
  const summaryQuery = useLedgerSummary({ dateFrom: from, dateTo: to })
  const summary = summaryQuery.data
  const pendingQuery = usePendingRecurringOccurrences()
  const pending = pendingQuery.data
  const state = combineLoadState(
    useQueryState(netWorthQuery),
    useQueryState(summaryQuery),
    useQueryState(pendingQuery),
  )
  const monthName = formatMonth(month, locale, { month: 'long' })
  const money = (value: number | undefined) =>
    value === undefined ? '—' : formatSignedMoney(value, locale)

  return (
    <Box component="section" aria-label={t('dashboard:tiles.aria')}>
      <Box
        sx={{
          display: 'grid',
          gap: { xs: 1.5, sm: 2 },
          gridTemplateColumns: {
            xs: 'repeat(2, minmax(0, 1fr))',
            sm: 'repeat(auto-fit, minmax(170px, 1fr))',
          },
        }}
      >
        <Tile
          label={t('dashboard:tiles.netWorth')}
          value={netWorth ? formatMoney(netWorth.netWorth, locale) : '—'}
          note={netWorth?.change && <Change change={netWorth.change} />}
          sx={HERO_SX}
        />
        <Tile
          label={t('dashboard:tiles.income')}
          value={money(summary?.income)}
          valueColor="primary.main"
          note={monthName}
        />
        <Tile
          label={t('dashboard:tiles.expense')}
          value={money(summary && -summary.expense)}
          valueColor="error.main"
          note={monthName}
        />
        <Tile
          label={t('dashboard:tiles.net')}
          value={money(summary?.net)}
          note={t('dashboard:tiles.transfersNotCounted')}
        />
        <Tile
          label={t('dashboard:tiles.waiting')}
          value={pending ? formatNumber(pending.length, locale, 0) : '—'}
          note={
            <Box component="span" sx={{ color: 'primary.main' }}>
              {t('dashboard:tiles.review')}
            </Box>
          }
          to="/recurring"
        />
      </Box>
      {state.loadError && <LoadFailedNotice message={state.loadError} onRetry={state.reload} />}
    </Box>
  )
}

interface TileProps {
  label: string
  value: string
  valueColor?: 'primary.main' | 'error.main'
  note?: ReactNode
  /** Makes the whole tile a link. */
  to?: string
  sx?: SxProps<Theme>
}

function Tile({ label, value, valueColor, note, to, sx }: TileProps) {
  // The hero tile overrides the muted colour for its own children.
  const mutedSx = (theme: Theme) => ({
    color: `var(--tile-muted, ${theme.palette.text.secondary})`,
  })
  return (
    <Paper
      variant="outlined"
      {...(to ? { component: RouterLink, to } : { role: 'group', 'aria-label': label })}
      sx={[
        {
          px: 2.25,
          py: 2,
          minWidth: 0,
          textDecoration: 'none',
          color: 'text.primary',
          ...(to && { '&:hover': { borderColor: 'primary.main' } }),
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      <Stack component="span" sx={{ gap: 0.5 }}>
        <Typography component="span" sx={[OVERLINE_SX, mutedSx]}>
          {label}
        </Typography>
        <Typography
          component="span"
          sx={{ ...FIGURE_SX, fontSize: 24, color: valueColor, ...WRAP_ANYWHERE }}
        >
          {value}
        </Typography>
        {note && (
          <Typography variant="caption" sx={mutedSx}>
            {note}
          </Typography>
        )}
      </Stack>
    </Paper>
  )
}

/** "▲ 2,430.10 (+8.9%) vs November"; the amount alone when the backend has no percentage. */
function Change({ change }: { change: NetWorthChange }) {
  const { t } = useTranslation('dashboard')
  const { locale } = useLocale()
  const { amount, percent, comparedTo } = change
  const sign = percent === null || percent === 0 ? '' : percent > 0 ? '+' : '−'
  return (
    <>
      {amount !== 0 && (
        <>
          <span role="img" aria-label={t(amount > 0 ? 'tiles.up' : 'tiles.down')}>
            {amount > 0 ? '▲' : '▼'}
          </span>{' '}
        </>
      )}
      {formatMoney(Math.abs(amount), locale)}
      {percent !== null && ` (${sign}${formatNumber(Math.abs(percent), locale, 1)}%)`}{' '}
      {t('tiles.versus', { month: formatMonth(comparedTo.slice(0, 7), locale, { month: 'long' }) })}
    </>
  )
}
