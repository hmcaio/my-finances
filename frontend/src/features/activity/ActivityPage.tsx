import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, Skeleton, Stack, Typography } from '@mui/material'
import type { AuditLogFilter } from '../../api/auditLog/auditLog'
import { useAuditLog } from '../../api/auditLog/auditLogQueries'
import { ErrorAlert } from '../../components/feedback/ErrorAlert'
import { fadeInSx } from '../../components/feedback/fadeIn'
import { LoadFailedNotice } from '../../components/feedback/LoadFailedNotice'
import { PaginationControls } from '../../components/table/PaginationControls'
import { useDelayedFlag } from '../../hooks/useDelayedFlag'
import { useQueryState } from '../../hooks/queryState'
import { useLocale } from '../../providers/locale/useLocale'
import { today } from '../../utils/localDate'
import { ActivityDayCard } from './components/ActivityDayCard'
import { ActivityEntryRow } from './components/ActivityEntryRow'
import { ActivityFilterBar } from './components/ActivityFilterBar'
import { groupEntriesByLocalDay } from './lib/groupByDay'
import { PageContainer } from '../../components/layout/PageContainer'
import { PageHeader } from '../../components/layout/PageHeader'

const PAGE_SIZE = 20

/**
 * Read-only Activity page (F025, F046, PRD S6.12): every logged change, newest first, as a
 * timeline of one card per day in the viewer's local time zone, filterable by date range/entity
 * type/action/origin. Each entry expands to its field-by-field before/after list. There is nothing to create/edit/delete
 * here - the log can't be written to from the app.
 */
export function ActivityPage() {
  const { t } = useTranslation('activity')
  const { locale } = useLocale()
  const [page, setPage] = useState(0)
  const [filters, setFilters] = useState<AuditLogFilter>({})
  const [error, setError] = useState<string | null>(null)
  const [expandedId, setExpandedId] = useState<string | null>(null)

  const query = useAuditLog(filters, page, PAGE_SIZE)
  const entries = query.data?.content
  const pageInfo = query.data
    ? { number: query.data.page.number, totalPages: query.data.page.totalPages }
    : null
  const state = useQueryState(query, setError)
  const showSkeleton = useDelayedFlag(state.loading)

  const now = today()
  const groups = useMemo(
    () => groupEntriesByLocalDay(entries ?? [], locale, now),
    [entries, locale, now],
  )

  function updateFilter(patch: Partial<AuditLogFilter>) {
    setFilters((prev) => ({ ...prev, ...patch }))
    setPage(0)
  }

  function clearFilters() {
    setFilters({})
    setPage(0)
  }

  function toggle(id: string) {
    setExpandedId((current) => (current === id ? null : id))
  }

  function retry() {
    setError(null)
    state.reload()
  }

  return (
    <PageContainer>
      <PageHeader title={t('title')} info={t('subtitle')} />

      <ErrorAlert message={error} onDismiss={() => setError(null)} />

      <ActivityFilterBar filters={filters} onChange={updateFilter} onClear={clearFilters} />

      {state.loadError ? (
        <LoadFailedNotice message={state.loadError} onRetry={retry} />
      ) : showSkeleton ? (
        <Stack sx={{ gap: 1 }}>
          {[0, 1, 2, 3].map((row) => (
            <Skeleton key={row} variant="rounded" height={56} />
          ))}
        </Stack>
      ) : entries && entries.length === 0 ? (
        <Typography sx={{ py: 4, textAlign: 'center', color: 'text.secondary' }}>
          {t('noActivity')}
        </Typography>
      ) : (
        <Box sx={fadeInSx}>
          {groups.map((group) => (
            <ActivityDayCard
              key={group.dateKey}
              title={group.dateKey === now ? t('day.today', { date: group.label }) : group.label}
            >
              {group.entries.map((entry) => (
                <ActivityEntryRow
                  key={entry.id}
                  entry={entry}
                  expanded={expandedId === entry.id}
                  onToggle={() => toggle(entry.id)}
                />
              ))}
            </ActivityDayCard>
          ))}
        </Box>
      )}

      <PaginationControls pageInfo={pageInfo} onPageChange={setPage} sx={{ mb: 3 }} />
    </PageContainer>
  )
}
