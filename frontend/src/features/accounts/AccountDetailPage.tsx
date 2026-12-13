import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Alert, Box, Chip, Skeleton, Stack, Typography } from '@mui/material'
import { useAccount } from '../../api/accounts/accountsQueries'
import { defaultErrorMessage } from '../../api/core/apiError'
import { useInstitutions } from '../../api/institutions/institutionsQueries'
import { fadeInSx } from '../../components/feedback/fadeIn'
import { combineLoadState, useQueryState } from '../../hooks/queryState'
import { useDelayedFlag } from '../../hooks/useDelayedFlag'
import { translateSeedName } from '../../i18n/seedNames'
import { nameLookup } from '../../utils/nameLookup'
import { ACCOUNT_TYPE_TONES, accountTypeLabel } from './lib/accountTypes'
import { AccountActionDialogs } from './components/AccountActionDialogs'
import { AccountRowActions } from './components/AccountRowActions'
import { AccountTiles } from './components/AccountTiles'
import { useAccountActions } from './hooks/useAccountActions'
import { AccountInvestmentProductsSection } from '../investments/products/components/AccountInvestmentProductsSection'
import { AccountLedger } from '../ledger/components/AccountLedger'
import { PageContainer } from '../../components/layout/PageContainer'
import { DetailHeader } from '../../components/layout/DetailHeader'
import { UpLink } from '../../components/layout/UpLink'
import { VISUALLY_HIDDEN_SX } from '../../components/layout/layoutSx'
import { ErrorAlert } from '../../components/feedback/ErrorAlert'
import { InitialsAvatar } from '../../components/display/InitialsAvatar'
import { toneSx } from '../../components/display/toneSx'
import { initials } from '../../utils/initials'
import { currentMonth, parseMonth } from '../../utils/localDate'

/**
 * Account detail view (F003, F049): the account with its actions in one menu, its headline figures,
 * what an `INVESTMENT` account holds, and one read-only Ledger section (F037) with its transactions
 * and transfers, month by month (the month is in the URL).
 */
export function AccountDetailPage() {
  const { t } = useTranslation(['accounts', 'common'])
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const month = parseMonth(searchParams.get('month')) ?? currentMonth()
  const [actionError, setActionError] = useState<string | null>(null)
  const actions = useAccountActions({
    setError: setActionError,
    onDeleted: () => void navigate('/accounts'),
  })
  const accountQuery = useAccount(id)
  const account = accountQuery.data
  const accountState = useQueryState(accountQuery, undefined, (err) =>
    defaultErrorMessage(err, { 404: t('accounts:detail.notFound') }),
  )
  const institutionsQuery = useInstitutions()
  const institutions = institutionsQuery.data
  const institutionsState = useQueryState(institutionsQuery)
  const institutionName = useMemo(
    () => nameLookup(institutions ?? [], (i) => translateSeedName('institutions', i.name, t)),
    [institutions, t],
  )
  // The header names the institution, so the page stays in its skeleton until both have loaded.
  const { loading, loadError: error } = combineLoadState(accountState, institutionsState)
  const showSkeleton = useDelayedFlag(loading)
  const back = { to: '/accounts', label: t('common:nav.accounts') }

  function changeMonth(next: string) {
    setSearchParams(
      (params) => {
        params.set('month', next)
        return params
      },
      { replace: true, preventScrollReset: true },
    )
  }

  return (
    <PageContainer>
      {!(account && institutions) && <UpLink {...back} />}

      {error && <Alert severity="error">{error}</Alert>}

      {showSkeleton && <AccountDetailSkeleton />}

      {account && institutions && (
        <Box sx={fadeInSx}>
          <DetailHeader
            back={back}
            leading={
              <InitialsAvatar
                text={initials(account.name)}
                tone={account.closed ? 'grey' : ACCOUNT_TYPE_TONES[account.type]}
                sx={{ width: 48, height: 48, borderRadius: '14px', fontSize: 16 }}
              />
            }
            title={account.name}
            subtitle={`${institutionName(account.institutionId)} · ${accountTypeLabel(account.type, t)}`}
            status={
              <Chip
                size="small"
                label={account.closed ? t('accounts:status.closed') : t('accounts:status.open')}
                sx={toneSx(account.closed ? 'grey' : 'teal')}
              />
            }
            actions={
              <AccountRowActions
                inHeader
                account={account}
                onEdit={actions.startEdit}
                onClose={actions.askClose}
                onDelete={actions.askDelete}
              />
            }
          />

          {/* While a dialog is open the error shows inside it: this one sits behind it. */}
          <ErrorAlert
            message={actions.dialogOpen ? null : actionError}
            onDismiss={() => setActionError(null)}
          />

          <AccountTiles account={account} />

          {account.type === 'INVESTMENT' && (
            <Box sx={{ mb: 3 }}>
              <AccountInvestmentProductsSection
                accountId={account.id}
                accountClosed={account.closed}
              />
            </Box>
          )}

          {/* No outlined frame: the day cards inside are the frames (F045). */}
          <Box component="section">
            <Typography component="h2" sx={VISUALLY_HIDDEN_SX}>
              {t('accounts:detail.ledger')}
            </Typography>
            <AccountLedger
              accountId={account.id}
              month={month}
              onMonthChange={changeMonth}
              showSummary={account.type !== 'INVESTMENT'}
            />
          </Box>

          <AccountActionDialogs
            actions={actions}
            error={actionError}
            onDismissError={() => setActionError(null)}
          />
        </Box>
      )}
    </PageContainer>
  )
}

/** Placeholder laid out like the loaded page: header, two tiles, the month's list. */
function AccountDetailSkeleton() {
  const { t } = useTranslation('accounts')
  return (
    <Box role="status" aria-label={t('detail.loading')}>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 1.75, mb: 3 }}>
        <Skeleton variant="rounded" width={48} height={48} />
        <Box sx={{ flex: 1 }}>
          <Skeleton variant="text" width={240} sx={{ typography: 'h4', maxWidth: '60%' }} />
          <Skeleton variant="text" width={160} />
        </Box>
      </Stack>
      <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2, mb: 3 }}>
        <Skeleton variant="rounded" height={108} />
        <Skeleton variant="rounded" height={108} />
      </Box>
      <Skeleton variant="rounded" height={160} />
    </Box>
  )
}
