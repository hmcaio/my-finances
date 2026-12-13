import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link as RouterLink } from 'react-router-dom'
import { Box, Link as MuiLink, Stack } from '@mui/material'
import { useLedger } from '../../../api/ledger/ledgerQueries'
import { ErrorAlert } from '../../../components/feedback/ErrorAlert'
import { MonthNavigator } from '../../../components/inputs/MonthNavigator'
import { combineLoadState, useQueryState } from '../../../hooks/queryState'
import { monthRange } from '../../../utils/localDate'
import { LedgerSummary } from './LedgerSummary'
import { LedgerTable } from './LedgerTable'
import { useLedgerLookups } from '../hooks/useLedgerLookups'

interface AccountLedgerProps {
  accountId: string
  /** `YYYY-MM`, from the page's address. */
  month: string
  onMonthChange: (month: string) => void
  /** The month's income / expense / net strip; off where it could only read zero. */
  showSummary: boolean
}

/**
 * The account detail page's transactions-and-transfers section (F037), replacing the two
 * separate embedded lists: the Ledger scoped to one account (a transfer matches either side),
 * read-only, with the month navigator and summary and a link to the full Ledger for that account
 * and month. The page keeps the month in the URL (F049), so a reload or a link keeps it. An
 * `INVESTMENT` account takes no transactions (PRD S5.4), so for it the list is only transfers and
 * the summary is left out.
 */
export function AccountLedger({
  accountId,
  month,
  onMonthChange,
  showSummary,
}: AccountLedgerProps) {
  const { t } = useTranslation(['ledger', 'common'])
  const [error, setError] = useState<string | null>(null)
  const { from, to } = monthRange(month)
  const { lookups, state: lookupsState } = useLedgerLookups(setError)
  const ledgerQuery = useLedger({ accountId: [accountId], dateFrom: from, dateTo: to })
  const ledgerState = useQueryState(ledgerQuery, setError)
  const tableState = combineLoadState(lookupsState, ledgerState)
  const ledger = ledgerQuery.data

  function retry() {
    setError(null)
    tableState.reload()
  }

  return (
    <Box>
      <ErrorAlert message={error} onDismiss={() => setError(null)} />

      <Stack
        direction="row"
        sx={{
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 2,
          mb: 2,
        }}
      >
        <MonthNavigator value={month} onChange={onMonthChange} />
        <MuiLink
          component={RouterLink}
          to={`/ledger?account=${encodeURIComponent(accountId)}&month=${month}`}
          underline="hover"
        >
          {t('ledger:accountSection.viewInLedger')}
          <span aria-hidden="true"> →</span>
        </MuiLink>
      </Stack>

      {showSummary && <LedgerSummary summary={ledger?.summary} />}

      <LedgerTable
        headingLevel="h3"
        aria-label={t('ledger:accountSection.aria')}
        entries={ledger?.entries}
        dayTotals={ledger?.dayTotals}
        state={tableState}
        onRetry={retry}
        lookups={lookups}
        emptyMessage={t('ledger:accountSection.emptyList')}
      />
    </Box>
  )
}
