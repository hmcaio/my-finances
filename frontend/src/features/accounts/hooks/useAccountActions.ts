import { useState } from 'react'
import type { Account } from '../../../api/accounts/accounts'
import {
  useCloseAccount,
  useDeleteAccount,
  useEditAccount,
} from '../../../api/accounts/accountsQueries'
import { useAction } from '../../../hooks/useAction'
import { useInlineEdit } from '../../../hooks/useInlineEdit'
import { isAccountEditValid } from '../lib/accountEdit'

interface AccountActionsInput {
  setError: (message: string | null) => void
  /** Called once an account is deleted: the detail page leaves for the list. */
  onDeleted?: () => void
}

/**
 * State and handlers of an account's writes, shared by the list and the account page: the edit
 * dialog (name and institution) and the close and delete confirmations.
 */
export function useAccountActions({ setError, onDeleted }: AccountActionsInput) {
  const editMutation = useEditAccount()
  const closeMutation = useCloseAccount()
  const deleteMutation = useDeleteAccount()

  const edit = useInlineEdit<{ name: string; institutionId: string | undefined }>({
    name: '',
    institutionId: undefined,
  })
  const { editingId, draft, cancel: cancelEdit } = edit
  const saveAction = useAction(setError)
  const [closeTarget, setCloseTarget] = useState<Account | null>(null)
  const closeAction = useAction(setError)
  const [deleteTarget, setDeleteTarget] = useState<Account | null>(null)
  const deleteAction = useAction(setError)

  function startEdit(account: Account) {
    setError(null)
    edit.start(account.id, { name: account.name, institutionId: account.institutionId })
  }

  async function saveEdit() {
    const { name, institutionId } = draft
    if (!editingId || !isAccountEditValid(name, institutionId) || !institutionId) return
    const saved = await saveAction.run(() =>
      editMutation.mutateAsync({ id: editingId, name: name.trim(), institutionId }),
    )
    if (saved) cancelEdit()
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
      onDeleted?.()
    }
  }

  return {
    startEdit,
    askClose,
    askDelete,
    /** A dialog is open, so it shows the error and the page banner does not. */
    dialogOpen: editingId !== null || closeTarget !== null || deleteTarget !== null,
    edit: {
      open: editingId !== null,
      name: draft.name,
      institutionId: draft.institutionId,
      setName: (name: string) => edit.setDraft((d) => ({ ...d, name })),
      setInstitutionId: (institutionId: string) => edit.setDraft((d) => ({ ...d, institutionId })),
      valid: isAccountEditValid(draft.name, draft.institutionId),
      pending: saveAction.pending,
      save: saveEdit,
      cancel: cancelEdit,
    },
    close: { target: closeTarget, pending: closeAction.pending, confirm: confirmClose },
    remove: { target: deleteTarget, pending: deleteAction.pending, confirm: confirmDelete },
  }
}

export type AccountActions = ReturnType<typeof useAccountActions>
