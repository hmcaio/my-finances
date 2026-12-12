import { useId, useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link as RouterLink } from 'react-router-dom'
import { Box, Button, Paper, Skeleton, Stack, Typography } from '@mui/material'
import { useAccounts } from '../../api/accounts/accountsQueries'
import { useCategories } from '../../api/categories/categoriesQueries'
import { usePaymentMethods } from '../../api/paymentMethods/paymentMethodsQueries'
import type { PendingRecurringOccurrence } from '../../api/recurringTemplates/recurringTemplates'
import {
  usePendingRecurringOccurrences,
  useRecurringTemplates,
} from '../../api/recurringTemplates/recurringTemplatesQueries'
import { CARD_TITLE_SX } from '../../components/display/cardSx'
import { InitialsAvatar } from '../../components/display/InitialsAvatar'
import { ErrorAlert } from '../../components/feedback/ErrorAlert'
import { fadeInSx } from '../../components/feedback/fadeIn'
import { LoadFailedNotice } from '../../components/feedback/LoadFailedNotice'
import { VISUALLY_HIDDEN_SX } from '../../components/layout/layoutSx'
import { combineLoadState, useQueryState } from '../../hooks/queryState'
import { useDelayedFlag } from '../../hooks/useDelayedFlag'
import { formatAxisDate, formatDate, formatMoney } from '../../i18n/format'
import { translateSeedName } from '../../i18n/seedNames'
import { useLocale } from '../../providers/locale/useLocale'
import { initials } from '../../utils/initials'
import { nameLookup } from '../../utils/nameLookup'
import { ConfirmOccurrenceDialog } from './components/ConfirmOccurrenceDialog'
import { DismissOccurrenceDialog } from './components/DismissOccurrenceDialog'
import { PendingOccurrenceRow } from './components/PendingOccurrenceRow'
import { compareNames } from '../../utils/sortByName'

interface PendingOccurrencesWidgetProps {
  /**
   * `card` (the dashboard): "Waiting to confirm" with a link to Recurring. `block` (the Recurring page):
   * the count of what is waiting, gold-edged, and absent when nothing is.
   */
  variant?: 'card' | 'block'
}

/**
 * The pending recurring occurrences with Confirm and Dismiss (F007, redrawn by F045), on the
 * dashboard and on the Recurring page. Loads its own data, so it drops onto a page without props.
 */
export function PendingOccurrencesWidget({ variant = 'card' }: PendingOccurrencesWidgetProps) {
  const { t } = useTranslation(['recurringTemplates', 'common'])
  const { locale } = useLocale()
  const [error, setError] = useState<string | null>(null)
  const templatesQuery = useRecurringTemplates()
  const templates = templatesQuery.data
  const templatesState = useQueryState(templatesQuery, setError)
  const categoriesQuery = useCategories()
  const categories = categoriesQuery.data
  const categoriesState = useQueryState(categoriesQuery, setError)
  const accountsQuery = useAccounts()
  const accounts = accountsQuery.data
  const accountsState = useQueryState(accountsQuery, setError)
  const paymentMethodsState = useQueryState(usePaymentMethods(), setError)
  const pendingQuery = usePendingRecurringOccurrences()
  // Soonest due first, then by the description on the row.
  const pending = useMemo(() => {
    const compare = compareNames(locale)
    const description = nameLookup(templates ?? [], (template) => template.description ?? '')
    return pendingQuery.data?.toSorted(
      (a, b) =>
        a.dueDate.localeCompare(b.dueDate) ||
        compare(description(a.templateId), description(b.templateId)),
    )
  }, [pendingQuery.data, templates, locale])
  const pendingState = useQueryState(pendingQuery, setError)

  const [confirmTarget, setConfirmTarget] = useState<PendingRecurringOccurrence | null>(null)
  const [dismissTarget, setDismissTarget] = useState<PendingRecurringOccurrence | null>(null)
  const headingId = useId()

  const templateById = useMemo(() => {
    const map = new Map((templates ?? []).map((template) => [template.id, template]))
    return (id: string) => map.get(id)
  }, [templates])
  const categoryName = useMemo(
    () => nameLookup(categories ?? [], (c) => translateSeedName('categories', c.name, t)),
    [categories, t],
  )
  const accountName = useMemo(() => nameLookup(accounts ?? [], (a) => a.name), [accounts])

  // Rows show only once every name can be resolved. Retry clears the stale banner and reloads.
  const state = combineLoadState(
    templatesState,
    categoriesState,
    accountsState,
    paymentMethodsState,
    pendingState,
  )
  const showSkeleton = useDelayedFlag(state.loading)
  function retry() {
    setError(null)
    state.reload()
  }

  const block = variant === 'block'
  const loaded = !state.loading && !state.loadError
  if (block && loaded && pending?.length === 0 && error === null) return null
  if (block && state.loading && !showSkeleton) return null

  function row(occurrence: PendingRecurringOccurrence) {
    const template = templateById(occurrence.templateId)
    const income = categories?.find((c) => c.id === template?.categoryId)?.type === 'INCOME'
    const title = template?.description ?? '—'
    const names = template
      ? [categoryName(template.categoryId), accountName(template.accountId)]
      : []
    const due = formatDate(occurrence.dueDate, locale)
    let leading: ReactNode = (
      <InitialsAvatar text={initials(title)} tone={income ? 'teal' : 'rust'} />
    )
    if (block) {
      leading = (
        <Box sx={{ width: 44, flexShrink: 0, textAlign: 'center' }}>
          <Box component="span" sx={VISUALLY_HIDDEN_SX}>
            {due}
          </Box>
          <Box aria-hidden="true">
            <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary' }}>
              {formatAxisDate(occurrence.dueDate, locale, 'month')}
            </Typography>
            <Typography sx={{ ...CARD_TITLE_SX, fontSize: 18, fontWeight: 800 }}>
              {Number(occurrence.dueDate.slice(8))}
            </Typography>
          </Box>
        </Box>
      )
    }
    return (
      <PendingOccurrenceRow
        key={occurrence.id}
        leading={leading}
        title={title}
        meta={[
          ...(block ? [] : [t('recurringTemplates:pending.due', { date: due })]),
          ...names,
        ].join(' · ')}
        amount={`${income ? '+' : '−'} ${formatMoney(occurrence.amount, locale)}`}
        amountColor={income ? 'primary.main' : 'error.main'}
        onConfirm={() => setConfirmTarget(occurrence)}
        onDismiss={() => {
          setError(null)
          setDismissTarget(occurrence)
        }}
      />
    )
  }

  const title =
    block && loaded
      ? t('recurringTemplates:pending.waiting', { count: pending?.length ?? 0 })
      : t('recurringTemplates:pending.title')

  return (
    <Paper
      component="section"
      variant="outlined"
      aria-labelledby={headingId}
      sx={[{ p: 2.5 }, block && ((theme) => ({ borderColor: theme.palette.gold }))]}
    >
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
        <Typography id={headingId} component="h2" sx={CARD_TITLE_SX}>
          {title}
        </Typography>
        {!block && (
          <Button component={RouterLink} to="/recurring" size="small">
            {t('common:nav.recurring')}
          </Button>
        )}
      </Stack>
      {block && loaded && (
        <Typography variant="caption" sx={{ display: 'block', mt: 1, color: 'text.secondary' }}>
          {t('recurringTemplates:pending.hint')}
        </Typography>
      )}

      {/* While the dismiss confirmation is open its error shows inside it: this one sits behind it. */}
      <ErrorAlert message={dismissTarget ? null : error} onDismiss={() => setError(null)} />

      {state.loading && showSkeleton && (
        <Box aria-busy="true">
          <Box component="span" sx={VISUALLY_HIDDEN_SX}>
            {t('common:loading')}
          </Box>
          <Skeleton variant="rounded" height={56} sx={{ mt: 1.5 }} />
        </Box>
      )}
      {state.loadError && <LoadFailedNotice message={state.loadError} onRetry={retry} />}
      {loaded &&
        (pending?.length === 0 ? (
          <Typography variant="body2" sx={{ mt: 1.5, color: 'text.secondary' }}>
            {t('recurringTemplates:pending.emptyList')}
          </Typography>
        ) : (
          <Box
            component="ul"
            aria-label={t('recurringTemplates:pending.aria')}
            sx={{ listStyle: 'none', m: 0, p: 0, mt: 1, ...fadeInSx }}
          >
            {pending?.map(row)}
          </Box>
        ))}

      {/* Mounted with the rows: its own queries would retry a failed list behind the notice. */}
      {loaded && (
        <>
          <ConfirmOccurrenceDialog
            occurrence={confirmTarget}
            defaultAccountId={
              confirmTarget ? (templateById(confirmTarget.templateId)?.accountId ?? '') : ''
            }
            onClose={() => setConfirmTarget(null)}
          />
          <DismissOccurrenceDialog
            occurrence={dismissTarget}
            onClose={() => {
              setDismissTarget(null)
              setError(null)
            }}
            onError={setError}
            error={error}
            onDismissError={() => setError(null)}
          />
        </>
      )}
    </Paper>
  )
}
