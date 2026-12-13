import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Button,
  Checkbox,
  DialogActions,
  DialogTitle,
  FormControlLabel,
  Stack,
} from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import type { Account } from '../../api/accounts/accounts'
import {
  useAccounts,
  useAccountTotals,
  useCloseAccount,
  useDeleteAccount,
  useEditAccount,
} from '../../api/accounts/accountsQueries'
import { useInstitutions } from '../../api/institutions/institutionsQueries'
import { useNetWorth } from '../../api/netWorth/netWorthQueries'
import { ConfirmDialog } from '../../components/feedback/ConfirmDialog'
import { ErrorAlert } from '../../components/feedback/ErrorAlert'
import { FormGrid, ResponsiveDialog } from '../../components/feedback/ResponsiveDialog'
import { combineLoadState, useQueryState } from '../../hooks/queryState'
import { useAction } from '../../hooks/useAction'
import { useInlineEdit } from '../../hooks/useInlineEdit'
import { translateSeedName } from '../../i18n/seedNames'
import { AccountCreateForm } from './components/AccountCreateForm'
import { isAccountEditValid } from './lib/accountEdit'
import { AccountCard } from './components/AccountCard'
import { AccountEditFields } from './components/AccountEditFields'
import { AccountRowActions } from './components/AccountRowActions'
import { AccountSections } from './components/AccountSections'
import { AccountTotalsStrip } from './components/AccountTotalsStrip'
import { PageContainer } from '../../components/layout/PageContainer'
import { PageHeader } from '../../components/layout/PageHeader'
import { FormDialogContent } from '../../components/feedback/FormDialogContent'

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
  const editMutation = useEditAccount()
  const closeMutation = useCloseAccount()
  const deleteMutation = useDeleteAccount()
  function institutionName(id: string): string | undefined {
    const institution = institutions?.find((i) => i.id === id)
    return institution && !institution.builtIn
      ? translateSeedName('institutions', institution.name, t)
      : undefined
  }

  const edit = useInlineEdit<{ name: string; institutionId: string | undefined }>({
    name: '',
    institutionId: undefined,
  })
  const { editingId, cancel: cancelEdit } = edit
  const editingName = edit.draft.name
  const editingInstitutionId = edit.draft.institutionId
  const saveAction = useAction(setError)
  const [addDialogOpen, setAddDialogOpen] = useState(false)

  const [closeTarget, setCloseTarget] = useState<Account | null>(null)
  const closeAction = useAction(setError)
  const [deleteTarget, setDeleteTarget] = useState<Account | null>(null)
  const deleteAction = useAction(setError)

  function startEdit(account: Account) {
    edit.start(account.id, { name: account.name, institutionId: account.institutionId })
  }

  function closeAddDialog() {
    setAddDialogOpen(false)
    setError(null)
  }

  async function saveEdit(id: string) {
    if (!isAccountEditValid(editingName, editingInstitutionId) || !editingInstitutionId) return
    const saved = await saveAction.run(() =>
      editMutation.mutateAsync({
        id,
        name: editingName.trim(),
        institutionId: editingInstitutionId,
      }),
    )
    if (saved) cancelEdit()
  }

  async function confirmClose() {
    if (!closeTarget) return
    if (await closeAction.run(() => closeMutation.mutateAsync(closeTarget.id))) {
      setCloseTarget(null)
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return
    if (await deleteAction.run(() => deleteMutation.mutateAsync(deleteTarget.id))) {
      setDeleteTarget(null)
    }
  }

  // A confirmation opens and cancels with a clean error, so a failure never follows into the next one.
  function askClose(account: Account | null) {
    setError(null)
    setCloseTarget(account)
  }

  function askDelete(account: Account | null) {
    setError(null)
    setDeleteTarget(account)
  }

  // One load state for the cards and the institutions they name: cards show only once every name
  // can be resolved. Retry clears the stale banner and reloads what failed.
  const listState = combineLoadState(institutionsState, accountsState)
  function retry() {
    setError(null)
    listState.reload()
  }

  const editDialogOpen = editingId !== null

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
        message={
          addDialogOpen || editDialogOpen || closeTarget !== null || deleteTarget !== null
            ? null
            : error
        }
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
                onEdit={startEdit}
                onClose={askClose}
                onDelete={askDelete}
              />
            }
          />
        )}
      />

      <ResponsiveDialog open={addDialogOpen} onClose={closeAddDialog} fullWidth maxWidth="sm">
        <DialogTitle>{t('accounts:addDialogTitle')}</DialogTitle>
        <AccountCreateForm
          dialog
          banner={<ErrorAlert message={error} onDismiss={() => setError(null)} />}
          onError={setError}
          onCreated={() => setAddDialogOpen(false)}
          onCancel={closeAddDialog}
        />
      </ResponsiveDialog>

      <ResponsiveDialog open={editDialogOpen} onClose={saveAction.pending ? undefined : cancelEdit}>
        <DialogTitle>{t('accounts:editDialogTitle')}</DialogTitle>
        <FormDialogContent>
          <ErrorAlert message={error} onDismiss={() => setError(null)} />
          <FormGrid>
            <AccountEditFields
              name={editingName}
              institutionId={editingInstitutionId}
              onNameChange={(name) => edit.setDraft((d) => ({ ...d, name }))}
              onInstitutionChange={(institutionId) =>
                edit.setDraft((d) => ({ ...d, institutionId }))
              }
              onSubmit={() => editingId && void saveEdit(editingId)}
            />
          </FormGrid>
        </FormDialogContent>
        <DialogActions>
          <Button onClick={cancelEdit} disabled={saveAction.pending}>
            {t('common:actions.cancel')}
          </Button>
          <Button
            variant="contained"
            disabled={saveAction.pending || !isAccountEditValid(editingName, editingInstitutionId)}
            onClick={() => editingId && void saveEdit(editingId)}
          >
            {t('accounts:saveChanges')}
          </Button>
        </DialogActions>
      </ResponsiveDialog>

      <ConfirmDialog
        open={closeTarget !== null}
        title={t('accounts:close.title', { name: closeTarget?.name })}
        body={t('accounts:close.body')}
        consequence={t('common:confirm.consequence.closeAccount')}
        confirmLabel={t('accounts:close.confirmLabel')}
        loading={closeAction.pending}
        error={error}
        onDismissError={() => setError(null)}
        onConfirm={() => void confirmClose()}
        onCancel={() => askClose(null)}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title={t('accounts:delete.title', { name: deleteTarget?.name })}
        body={t('accounts:delete.body')}
        consequence={
          deleteTarget?.openingBalance ? t('common:confirm.consequence.deleteAccount') : undefined
        }
        danger
        confirmLabel={t('accounts:delete.confirmLabel')}
        loading={deleteAction.pending}
        error={error}
        onDismissError={() => setError(null)}
        onConfirm={() => void confirmDelete()}
        onCancel={() => askDelete(null)}
      />
    </PageContainer>
  )
}
