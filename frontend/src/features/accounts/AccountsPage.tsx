import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Checkbox, FormControlLabel, Stack } from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import { useAccounts, useAccountTotals } from '../../api/accounts/accountsQueries'
import { useInstitutions } from '../../api/institutions/institutionsQueries'
import { useNetWorth } from '../../api/netWorth/netWorthQueries'
import { ErrorAlert } from '../../components/feedback/ErrorAlert'
import { DialogHeader, ResponsiveDialog } from '../../components/feedback/ResponsiveDialog'
import { combineLoadState, useQueryState } from '../../hooks/queryState'
import { translateSeedName } from '../../i18n/seedNames'
import { AccountCreateForm } from './components/AccountCreateForm'
import { AccountCard } from './components/AccountCard'
import { AccountActionDialogs } from './components/AccountActionDialogs'
import { AccountRowActions } from './components/AccountRowActions'
import { AccountSections } from './components/AccountSections'
import { AccountTotalsStrip } from './components/AccountTotalsStrip'
import { useAccountActions } from './hooks/useAccountActions'
import { PageContainer } from '../../components/layout/PageContainer'
import { PageHeader } from '../../components/layout/PageHeader'

/**
 * Account list/management screen (F003, redesigned by F045): a totals strip (group totals and net
 * worth, both the API's), then a card per account in its account group, closed ones apart behind
 * "Show closed" (default: hidden, PRD S5.4). A card opens the account page; its menu edits
 * name/institution (the only editable fields), closes behind a non-reversible confirmation, or
 * deletes, which the backend allows only for an account with no history (ADR 0017). The edit and
 * add forms are dialogs at every size.
 */
export function AccountsPage() {
  const { t } = useTranslation(['accounts', 'common'])
  const [includeClosed, setIncludeClosed] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const accountsQuery = useAccounts(includeClosed)
  const accounts = accountsQuery.data
  const accountsState = useQueryState(accountsQuery, setError)
  const institutionsQuery = useInstitutions()
  const institutions = institutionsQuery.data
  const institutionsState = useQueryState(institutionsQuery, setError)
  // Open accounts only, whatever is shown: closed ones are their own section, and the strip has
  // to agree with net worth.
  const totalsQuery = useAccountTotals(false)
  useQueryState(totalsQuery, setError)
  const netWorthQuery = useNetWorth()
  useQueryState(netWorthQuery, setError)
  function institutionName(id: string): string | undefined {
    const institution = institutions?.find((i) => i.id === id)
    return institution && !institution.builtIn
      ? translateSeedName('institutions', institution.name, t)
      : undefined
  }

  const actions = useAccountActions({ setError })
  const [addDialogOpen, setAddDialogOpen] = useState(false)

  function closeAddDialog() {
    setAddDialogOpen(false)
    setError(null)
  }

  // One load state for the cards and the institutions they name: cards show only once every name
  // can be resolved. Retry clears the stale banner and reloads what failed.
  const listState = combineLoadState(institutionsState, accountsState)
  function retry() {
    setError(null)
    listState.reload()
  }

  return (
    <PageContainer>
      <PageHeader title={t('accounts:title')} info={t('accounts:description')}>
        <Stack
          direction="row"
          sx={{ flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: 1.5 }}
        >
          <FormControlLabel
            control={
              <Checkbox
                checked={includeClosed}
                onChange={(e) => setIncludeClosed(e.target.checked)}
              />
            }
            label={t('accounts:showClosed')}
            sx={{ color: 'text.secondary', '& .MuiFormControlLabel-label': { fontSize: 14 } }}
          />
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => setAddDialogOpen(true)}
          >
            {t('accounts:addButton')}
          </Button>
        </Stack>
      </PageHeader>

      {/* While a dialog is open a save error shows inside it: this one sits behind it. */}
      <ErrorAlert
        message={addDialogOpen || actions.dialogOpen ? null : error}
        onDismiss={() => setError(null)}
      />

      <AccountTotalsStrip totals={totalsQuery.data} netWorth={netWorthQuery.data?.netWorth} />

      <AccountSections
        accounts={accounts}
        totals={totalsQuery.data}
        state={listState}
        onRetry={retry}
        showClosed={includeClosed}
        renderCard={(account) => (
          <AccountCard
            account={account}
            institution={institutionName(account.institutionId)}
            actions={
              <AccountRowActions
                account={account}
                onEdit={actions.startEdit}
                onClose={actions.askClose}
                onDelete={actions.askDelete}
              />
            }
          />
        )}
      />

      <ResponsiveDialog open={addDialogOpen} onClose={closeAddDialog} fullWidth maxWidth="sm">
        <DialogHeader title={t('accounts:addDialogTitle')} onClose={closeAddDialog} />
        <AccountCreateForm
          dialog
          banner={<ErrorAlert message={error} onDismiss={() => setError(null)} />}
          onError={setError}
          onCreated={() => setAddDialogOpen(false)}
          onCancel={closeAddDialog}
        />
      </ResponsiveDialog>

      <AccountActionDialogs actions={actions} error={error} onDismissError={() => setError(null)} />
    </PageContainer>
  )
}
