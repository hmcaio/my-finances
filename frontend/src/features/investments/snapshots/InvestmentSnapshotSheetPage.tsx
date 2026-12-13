import { useRef, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link as RouterLink } from 'react-router-dom'
import { Box, Button, Skeleton, Typography } from '@mui/material'
import { ErrorAlert } from '../../../components/feedback/ErrorAlert'
import { LoadFailedNotice } from '../../../components/feedback/LoadFailedNotice'
import { PageContainer } from '../../../components/layout/PageContainer'
import { PageHeader } from '../../../components/layout/PageHeader'
import { PageSection } from '../../../components/layout/PageSection'
import { SnapshotSheetBar } from './components/SnapshotSheetBar'
import { SnapshotSheetGroups } from './components/SnapshotSheetGroups'
import { useSnapshotSheet } from './hooks/useSnapshotSheet'
import { groupByAccount } from './lib/sheetGroups'
import { DateField } from '../../../components/inputs/DateField'
import { useDelayedFlag } from '../../../hooks/useDelayedFlag'
import { useLocale } from '../../../providers/locale/useLocale'

/**
 * The snapshot sheet (F040, F049, PRD S6.6) at `/investments/snapshots`: one row per open holding
 * with a blank balance input, grouped by account, one date for every row. Blank rows are skipped;
 * the filled ones are saved together through one atomic request (all or none), so a failure is
 * always one more click and never retyping. The rows, validation and error mapping are in
 * `lib/snapshotSheet.ts`; the state in `hooks/useSnapshotSheet.ts`.
 */
export function InvestmentSnapshotSheetPage() {
  const { t } = useTranslation('investmentSnapshots')
  const { t: tCommon } = useTranslation()
  const { locale } = useLocale()
  const sheet = useSnapshotSheet()
  const saveButtonRef = useRef<HTMLButtonElement>(null)
  const empty = sheet.rows?.length === 0
  const rows = sheet.rows ?? []
  const showSkeleton = useDelayedFlag(sheet.loadState.loading)

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (sheet.canSave) void sheet.save()
  }

  const header = (
    <PageHeader
      title={t('sheet.title')}
      info={t('sheet.description')}
      back={{ to: '/investments', label: tCommon('nav.investments') }}
    >
      {!empty && (
        <DateField
          label={t('sheet.dateLabel')}
          required
          value={sheet.date}
          onChange={sheet.setDate}
          sx={{ width: { xs: '100%', sm: 200 } }}
        />
      )}
    </PageHeader>
  )

  return (
    <PageContainer>
      {empty ? (
        <>
          {header}
          <PageSection>
            <Typography sx={{ color: 'text.secondary', mb: 2 }}>{t('sheet.empty')}</Typography>
            <Button component={RouterLink} to="/investments?tab=products" variant="outlined">
              {t('sheet.emptyLink')}
            </Button>
          </PageSection>
        </>
      ) : (
        <Box component="form" noValidate onSubmit={handleSubmit}>
          {header}
          <ErrorAlert message={sheet.error} onDismiss={sheet.dismissError} />
          <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mb: 2 }}>
            {tCommon('form.requiredHint')}
          </Typography>

          {sheet.loadState.loadError && (
            <LoadFailedNotice
              message={sheet.loadState.loadError}
              onRetry={sheet.loadState.reload}
            />
          )}
          {sheet.loadState.loading && showSkeleton && (
            <Box role="status" aria-label={t('sheet.loading')}>
              <Skeleton variant="rounded" height={240} />
            </Box>
          )}

          {sheet.rows && (
            <>
              <SnapshotSheetGroups
                groups={groupByAccount(rows, locale)}
                inputs={sheet.inputs}
                onInputChange={sheet.setInput}
                rowError={sheet.rowError}
                saveButtonRef={saveButtonRef}
              />
              <SnapshotSheetBar
                filled={
                  rows.filter((row) => (sheet.inputs[row.holdingId] ?? '').trim() !== '').length
                }
                total={rows.length}
                date={sheet.date}
                canSave={sheet.canSave}
                saveButtonRef={saveButtonRef}
              />
            </>
          )}
        </Box>
      )}
    </PageContainer>
  )
}
