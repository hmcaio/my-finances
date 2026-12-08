import { useTranslation } from 'react-i18next'
import { Box } from '@mui/material'
import type { NetWorthChange } from '../../../api/netWorth/netWorth'
import { useLedgerSummary } from '../../../api/ledger/ledgerQueries'
import { useNetWorth } from '../../../api/netWorth/netWorthQueries'
import { usePendingRecurringOccurrences } from '../../../api/recurringTemplates/recurringTemplatesQueries'
import { StatTile } from '../../../components/display/StatTile'
import { LoadFailedNotice } from '../../../components/feedback/LoadFailedNotice'
import { combineLoadState, useQueryState } from '../../../hooks/queryState'
import { formatMoney, formatMonth, formatNumber, formatSignedMoney } from '../../../i18n/format'
import { useLocale } from '../../../providers/locale/useLocale'
import { currentMonth, monthRange } from '../../../utils/localDate'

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
        <StatTile
          label={t('dashboard:tiles.netWorth')}
          value={netWorth ? formatMoney(netWorth.netWorth, locale) : '—'}
          note={netWorth?.change && <Change change={netWorth.change} />}
          hero
          sx={{ gridColumn: { xs: '1 / -1', sm: 'auto' } }}
        />
        <StatTile
          label={t('dashboard:tiles.income')}
          value={money(summary?.income)}
          valueColor="primary.main"
          note={monthName}
        />
        <StatTile
          label={t('dashboard:tiles.expense')}
          value={money(summary && -summary.expense)}
          valueColor="error.main"
          note={monthName}
        />
        <StatTile
          label={t('dashboard:tiles.net')}
          value={money(summary?.net)}
          note={t('dashboard:tiles.transfersNotCounted')}
        />
        <StatTile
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
