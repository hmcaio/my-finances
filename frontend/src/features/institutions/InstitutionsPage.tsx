import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Box,
  Button,
  IconButton,
  Paper,
  Stack,
  Table,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material'
import DeleteIcon from '@mui/icons-material/Delete'
import { INSTITUTION_NAME_MAX_LENGTH, type Institution } from '../../api/institutions/institutions'
import {
  useInstitutions,
  useCreateInstitution,
  useRenameInstitution,
  useDeleteInstitution,
} from '../../api/institutions/institutionsQueries'
import { ErrorAlert } from '../../components/feedback/ErrorAlert'
import { AddFormDialog } from '../../components/feedback/AddFormDialog'
import { ConfirmDialog } from '../../components/feedback/ConfirmDialog'
import { InlineEditActions } from '../../components/table/InlineEditActions'
import { DataTableBody } from '../../components/table/DataTableBody'
import { useAction } from '../../hooks/useAction'
import { useAddDialog } from '../../hooks/useAddDialog'
import { useInlineEdit } from '../../hooks/useInlineEdit'
import { useQueryState } from '../../hooks/queryState'
import { translateSeedName } from '../../i18n/seedNames'
import { sortInstitutions } from './sortInstitutions'

/**
 * The Settings tab for institutions (F017 spec): table with name, inline rename,
 * add-new dialog, delete after a confirm (F049). The built-in "No institution" row is listed first and has both Rename
 * and Delete hidden (F034/ADR 0028: the backend now rejects both with 409, mirroring Category's
 * built-in-row guard) - every other row stays fully editable.
 *
 * Responsive (F021): Name is the only data column, so per the spec's 1-2-column rule this stays a
 * plain table at every size. The Add button opens a single Name field in a
 * `ResponsiveDialog` (one-column, full screen below `sm`) instead of the panel that used to sit
 * below the table. Inline rename (including the built-in row's) stays inline at every size: the
 * table never reflows into cards, so the row's own text field is already just as usable on a phone
 * as on desktop.
 */
export function InstitutionsPage() {
  const { t } = useTranslation(['institutions', 'common'])
  const [error, setError] = useState<string | null>(null)
  const institutionsQuery = useInstitutions()
  const institutions = institutionsQuery.data
  const institutionsState = useQueryState(institutionsQuery, setError)
  const createMutation = useCreateInstitution()
  const renameMutation = useRenameInstitution()
  const deleteMutation = useDeleteInstitution()
  const sorted = useMemo(() => sortInstitutions(institutions ?? []), [institutions])

  const edit = useInlineEdit('')
  const { editingId, draft: editingName, setDraft: setEditingName, cancel: cancelEdit } = edit
  const saveAction = useAction(setError)

  const addAction = useAction(setError)
  const addDialog = useAddDialog('')

  const deleteAction = useAction(setError)
  const [deleteTarget, setDeleteTarget] = useState<Institution | null>(null)

  function closeAddDialog() {
    addDialog.close()
    setError(null)
  }

  async function handleAdd() {
    if (!addDialog.draft.trim()) return
    const added = await addAction.run(() =>
      createMutation.mutateAsync({ name: addDialog.draft.trim() }),
    )
    if (added) addDialog.close()
  }

  function startEdit(institution: Institution) {
    edit.start(institution.id, institution.name)
  }

  async function saveEdit(id: string) {
    if (!editingName.trim()) return
    if (await saveAction.run(() => renameMutation.mutateAsync({ id, name: editingName.trim() })))
      cancelEdit()
  }

  /** Opens the confirm (`null` closes it) with no error left over from before. */
  function askDelete(institution: Institution | null) {
    setError(null)
    setDeleteTarget(institution)
  }

  async function confirmDelete() {
    if (!deleteTarget) return
    if (await deleteAction.run(() => deleteMutation.mutateAsync(deleteTarget.id))) {
      setDeleteTarget(null)
    }
  }

  // Clears the stale banner before retrying, so it doesn't outlive a successful retry.
  function retry() {
    setError(null)
    institutionsState.reload()
  }

  return (
    <>
      <Stack direction="row" sx={{ justifyContent: 'flex-end', mb: 2 }}>
        <Button variant="contained" onClick={addDialog.show}>
          {t('institutions:addButton')}
        </Button>
      </Stack>

      {/* While a dialog is open its error shows inside it: this one sits behind it. */}
      <ErrorAlert
        message={addDialog.isOpen || deleteTarget ? null : error}
        onDismiss={() => setError(null)}
      />

      <Paper variant="outlined">
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>{t('common:actions.name')}</TableCell>
                <TableCell align="right">{t('common:actions.actions')}</TableCell>
              </TableRow>
            </TableHead>
            <DataTableBody state={institutionsState} onRetry={retry} columns={2} actionsColumn>
              {institutions?.length === 0 && (
                <TableRow>
                  <TableCell colSpan={2} align="center">
                    <Typography sx={{ color: 'text.secondary' }}>
                      {t('institutions:emptyList')}
                    </Typography>
                  </TableCell>
                </TableRow>
              )}
              {sorted.map((institution) => (
                <TableRow key={institution.id}>
                  <TableCell>
                    {editingId === institution.id ? (
                      <TextField
                        size="small"
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        slotProps={{ htmlInput: { maxLength: INSTITUTION_NAME_MAX_LENGTH } }}
                        autoFocus
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void saveEdit(institution.id)
                          if (e.key === 'Escape') cancelEdit()
                        }}
                      />
                    ) : (
                      translateSeedName('institutions', institution.name, t)
                    )}
                  </TableCell>
                  <TableCell align="right">
                    {/* F034/ADR 0028: closes the same rename gap Category already closed (issue
                        #117) - both Rename and Delete are rendered-but-hidden for the built-in
                        row, not omitted, so the row height matches every other row (`visibility:
                        hidden`, not `display: none`, keeps them out of the accessibility tree and
                        tab order, same as not rendering them). */}
                    <Box
                      sx={institution.builtIn ? { visibility: 'hidden' } : undefined}
                      aria-hidden={institution.builtIn || undefined}
                    >
                      <InlineEditActions
                        editing={editingId === institution.id}
                        onEdit={() => startEdit(institution)}
                        onSave={() => void saveEdit(institution.id)}
                        onCancel={cancelEdit}
                        editLabel={t('common:actions.rename')}
                      />
                      {editingId !== institution.id && (
                        <IconButton
                          size="small"
                          aria-label={t('common:actions.delete')}
                          onClick={() => askDelete(institution)}
                        >
                          <DeleteIcon fontSize="small" />
                        </IconButton>
                      )}
                    </Box>
                  </TableCell>
                </TableRow>
              ))}
            </DataTableBody>
          </Table>
        </TableContainer>
      </Paper>

      <Typography variant="body2" sx={{ color: 'text.secondary', mt: 2, mb: 3 }}>
        {t('institutions:description')}
      </Typography>

      <ConfirmDialog
        open={deleteTarget !== null}
        title={t('institutions:delete.title', {
          name: translateSeedName('institutions', deleteTarget?.name ?? '', t),
        })}
        body={t('institutions:delete.body')}
        confirmLabel={t('institutions:delete.confirmLabel')}
        danger
        loading={deleteAction.pending}
        error={error}
        onDismissError={() => setError(null)}
        onConfirm={() => void confirmDelete()}
        onCancel={() => askDelete(null)}
      />

      <AddFormDialog
        open={addDialog.isOpen}
        title={t('institutions:addDialogTitle')}
        error={error}
        onDismissError={() => setError(null)}
        busy={addAction.pending}
        canSubmit={!!addDialog.draft.trim()}
        columns={1}
        onSubmit={() => void handleAdd()}
        onCancel={closeAddDialog}
      >
        <TextField
          label={t('common:actions.name')}
          size="small"
          value={addDialog.draft}
          onChange={(e) => addDialog.setDraft(e.target.value)}
          slotProps={{ htmlInput: { maxLength: INSTITUTION_NAME_MAX_LENGTH } }}
          autoFocus
          required
        />
      </AddFormDialog>
    </>
  )
}
