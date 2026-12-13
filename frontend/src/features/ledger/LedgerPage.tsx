import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { Alert, Box, Button, Stack, Typography } from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import type { LedgerEntry } from '../../api/ledger/ledger'
import { useLedger } from '../../api/ledger/ledgerQueries'
import { useDeleteTransaction, useTransaction } from '../../api/transactions/transactionsQueries'
import { useDeleteTransfer, useTransfer } from '../../api/transfers/transfersQueries'
import { ConfirmDialog } from '../../components/feedback/ConfirmDialog'
import { ErrorAlert } from '../../components/feedback/ErrorAlert'
import { PeriodControl } from '../../components/inputs/PeriodControl'
import { combineLoadState, useQueryState } from '../../hooks/queryState'
import { useAction } from '../../hooks/useAction'
import { EntryDialog } from './components/EntryDialog'
import { LedgerFilters } from './components/LedgerFilters'
import { LedgerSummary } from './components/LedgerSummary'
import { LedgerTable } from './components/LedgerTable'
import { RecurringSection } from './components/RecurringSection'
import type { EntryType } from './lib/entryDraft'
import {
  isAllTime,
  parseLedgerView,
  serializeLedgerView,
  toLedgerFilter,
  type LedgerView,
} from './lib/ledgerSearchParams'
import { useConsumeNavigationState } from './hooks/useConsumeNavigationState'
import { useFocusParam } from './hooks/useFocusParam'
import { useLedgerLookups } from './hooks/useLedgerLookups'
import { PageContainer } from '../../components/layout/PageContainer'
import { PageHeader } from '../../components/layout/PageHeader'

/** What a row's edit button points at; the full record is fetched by id before its dialog opens. */
interface EditTarget {
  kind: 'transaction' | 'transfer'
  id: string
}

/** The fuel category the Fuel page's "add fill-up" link passes in the navigation state, if any. */
const readPresetCategoryId = (state: unknown) =>
  (state as { presetCategoryId?: string } | null)?.presetCategoryId

/**
 * The Ledger (F037, PRD S6.16): transactions and transfers interleaved in one list, newest first,
 * scoped to a month (or a custom range / all time), with income/expense/net for the scope, a type
 * filter and accent-insensitive text search. Replaces the separate Transactions and Transfers
 * pages. The whole view (period, filters, search) lives in the URL query string so a link or
 * refresh restores it; the list loads whole, capped at 1,000 rows with a notice.
 *
 * <p>Create, edit and delete go through the existing transaction and transfer endpoints: "New
 * entry" opens the New entry dialog (F040) on Expense, whose toggle reaches Income and Transfer,
 * and a row's Edit fetches the full record by id (a ledger row carries only the list columns) and
 * opens the same dialog with the type fixed. `?focus={transferId}` (the product page's "View confirmation" link)
 * opens that transfer the same way, whatever the current period; `location.state.presetCategoryId`
 * (the Fuel page's "add fill-up") opens the dialog on Expense with that category chosen.
 */
export function LedgerPage() {
  const { t } = useTranslation(['ledger', 'transactions', 'transfers', 'common'])
  const [searchParams, setSearchParams] = useSearchParams()
  const view = useMemo(() => parseLedgerView(searchParams), [searchParams])
  const [error, setError] = useState<string | null>(null)

  const {
    lookups,
    state: lookupsState,
    accounts,
    categories,
    paymentMethods,
  } = useLedgerLookups(setError)
  // The Recurring section is a month's (F043): a range or all time keeps those rows in the list.
  const ledgerQuery = useLedger({
    ...toLedgerFilter(view),
    ...(view.scope === 'month' && { recurring: true }),
  })
  const ledger = ledgerQuery.data
  const confirmedCount = ledger?.recurring?.confirmed.length ?? 0
  const ledgerState = useQueryState(ledgerQuery, setError)
  const tableState = combineLoadState(lookupsState, ledgerState)
  const recurring = tableState.loading || tableState.loadError ? null : ledger?.recurring
  const sectionRows = recurring
    ? recurring.confirmed.length + recurring.pending.length + recurring.upcoming.length
    : 0
  // With nothing left for the list, its "nothing found" card would contradict the section above.
  const onlySectionRows = ledger?.entries.length === 0 && sectionRows > 0

  const deleteTransaction = useDeleteTransaction()
  const deleteTransfer = useDeleteTransfer()

  // --- view state in the URL --------------------------------------------------------------------
  function updateView(patch: Partial<LedgerView>, options?: { replace?: boolean }) {
    // `focus` is consumed on arrival (below), so it never survives a view change.
    setSearchParams(serializeLedgerView({ ...view, ...patch, focus: '' }), {
      replace: options?.replace ?? false,
      preventScrollReset: true,
    })
  }

  // --- dialogs ------------------------------------------------------------------------------------
  // The Fuel page's "add fill-up" arrives with the fuel category in the navigation state, consumed
  // once so the dialog opens straight into an add form for it (and a back-navigation does not).
  const presetCategoryId = useConsumeNavigationState(readPresetCategoryId)
  const [newEntry, setNewEntry] = useState<{
    type: EntryType
    presetCategoryId?: string
  } | null>(() => (presetCategoryId ? { type: 'EXPENSE', presetCategoryId } : null))
  const [editTarget, setEditTarget] = useState<EditTarget | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<LedgerEntry | null>(null)
  const deleteAction = useAction(setError)

  // `?focus={transferId}` opens that transfer for editing, then drops only the `focus` key.
  useFocusParam(view.focus, (id) => setEditTarget({ kind: 'transfer', id }))

  // Edit: fetch the full record, then open its dialog. `useTransaction`/`useTransfer` are disabled
  // while their id is `null`.
  const transactionToEdit = useTransaction(
    editTarget?.kind === 'transaction' ? editTarget.id : null,
  )
  const transferToEdit = useTransfer(editTarget?.kind === 'transfer' ? editTarget.id : null)
  const editLoadFailed =
    editTarget !== null &&
    (editTarget.kind === 'transaction' ? transactionToEdit.isError : transferToEdit.isError)
  const editLoadError = editLoadFailed ? t('ledger:editNotFound') : null
  const editingTransaction = editTarget?.kind === 'transaction' ? transactionToEdit.data : undefined
  const editingTransfer = editTarget?.kind === 'transfer' ? transferToEdit.data : undefined
  const dialogOpen =
    newEntry !== null || editingTransaction !== undefined || editingTransfer !== undefined

  function closeDialogs() {
    setNewEntry(null)
    setEditTarget(null)
    setError(null)
  }

  async function confirmDelete() {
    if (!deleteTarget) return
    const deleted = await deleteAction.run(() =>
      deleteTarget.type === 'TRANSFER'
        ? deleteTransfer.mutateAsync(deleteTarget.id)
        : deleteTransaction.mutateAsync(deleteTarget.id),
    )
    if (deleted) setDeleteTarget(null)
  }

  // `ask(entry)` opens the delete confirmation and `ask(null)` cancels it, both with a clean error.
  function askDelete(entry: LedgerEntry | null) {
    setError(null)
    setDeleteTarget(entry)
  }

  function retry() {
    setError(null)
    tableState.reload()
  }

  function edit(entry: LedgerEntry) {
    setEditTarget({ kind: entry.type === 'TRANSFER' ? 'transfer' : 'transaction', id: entry.id })
  }

  const searching = view.q.trim() !== ''
  const showSearchAllTime =
    searching &&
    !isAllTime(view) &&
    !tableState.loading &&
    !tableState.loadError &&
    ledger?.entries.length === 0 &&
    confirmedCount === 0
  const bannerError = dialogOpen || deleteTarget !== null ? null : (error ?? editLoadError)

  return (
    <PageContainer>
      <PageHeader title={t('ledger:title')} info={t('ledger:description')}>
        <Stack
          direction="row"
          sx={{ flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: 2 }}
        >
          <PeriodControl value={view} onChange={updateView} sx={{ mb: 0 }} />
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => setNewEntry({ type: 'EXPENSE' })}
          >
            {t('ledger:newEntry')}
          </Button>
        </Stack>
      </PageHeader>

      {/* While a dialog is open a save error shows inside it: this one sits behind it. */}
      <ErrorAlert
        message={bannerError}
        onDismiss={() => {
          setError(null)
          if (editLoadError) setEditTarget(null)
        }}
      />

      <LedgerSummary summary={ledger?.summary} />

      <LedgerFilters
        view={view}
        onChange={updateView}
        accounts={accounts}
        categories={categories}
        paymentMethods={paymentMethods}
      />

      {ledger?.truncated && (
        <Alert severity="info" sx={{ mb: 2 }}>
          {t('ledger:truncated', { count: ledger.entries.length + confirmedCount })}
        </Alert>
      )}

      <RecurringSection
        recurring={recurring}
        lookups={lookups}
        onEdit={edit}
        onDelete={askDelete}
      />

      <Box sx={{ mb: 2 }}>
        {!onlySectionRows && (
          <LedgerTable
            entries={ledger?.entries}
            dayTotals={ledger?.dayTotals}
            state={tableState}
            onRetry={retry}
            lookups={lookups}
            onEdit={edit}
            onDelete={askDelete}
            emptyMessage={searching ? t('ledger:empty.noMatches') : t('ledger:empty.noEntries')}
          />
        )}
        {showSearchAllTime && (
          <Stack direction="row" sx={{ justifyContent: 'center', mt: 1 }}>
            <Button onClick={() => updateView({ scope: 'range', from: '', to: '' })}>
              {t('ledger:empty.searchAllTime')}
            </Button>
          </Stack>
        )}
        {(ledger?.entries.length ?? 0) > 0 && (
          <Typography variant="caption" component="p" sx={{ color: 'text.secondary', mt: 3 }}>
            {t('ledger:day.footnote')}
          </Typography>
        )}
      </Box>

      {newEntry !== null && (
        <EntryDialog
          initialType={newEntry.type}
          presetCategoryId={newEntry.presetCategoryId}
          onClose={closeDialogs}
        />
      )}
      {editingTransaction !== undefined && (
        <EntryDialog
          key={editingTransaction.id}
          editingTransaction={editingTransaction}
          onClose={closeDialogs}
        />
      )}
      {editingTransfer !== undefined && (
        <EntryDialog
          key={editingTransfer.id}
          editingTransfer={editingTransfer}
          onClose={closeDialogs}
        />
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title={
          deleteTarget?.type === 'TRANSFER'
            ? t('transfers:deleteConfirm.title')
            : t('transactions:deleteConfirm.title')
        }
        body={
          deleteTarget?.type === 'TRANSFER'
            ? t('transfers:deleteConfirm.body')
            : t('transactions:deleteConfirm.body')
        }
        danger
        confirmLabel={
          deleteTarget?.type === 'TRANSFER'
            ? t('transfers:deleteConfirm.confirmLabel')
            : t('transactions:deleteConfirm.confirmLabel')
        }
        loading={deleteAction.pending}
        error={error}
        onDismissError={() => setError(null)}
        onConfirm={() => void confirmDelete()}
        onCancel={() => askDelete(null)}
      />
    </PageContainer>
  )
}
