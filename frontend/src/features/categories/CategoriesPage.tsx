import { useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Box,
  Button,
  Chip,
  IconButton,
  MenuItem,
  Select,
  Stack,
  Table,
  TableCell,
  TableContainer,
  TableRow,
  TextField,
  Typography,
} from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import DeleteIcon from '@mui/icons-material/Delete'
import {
  CATEGORY_NAME_MAX_LENGTH,
  isProtectedCategory,
  type Category,
  type CategoryType,
} from '../../api/categories/categories'
import {
  useCategories,
  useCreateCategory,
  useDeleteCategory,
  useRenameCategory,
} from '../../api/categories/categoriesQueries'
import { ErrorAlert } from '../../components/feedback/ErrorAlert'
import { AddFormDialog } from '../../components/feedback/AddFormDialog'
import { InlineEditActions } from '../../components/table/InlineEditActions'
import { DataTableBody } from '../../components/table/DataTableBody'
import { useAction } from '../../hooks/useAction'
import { useAddDialog } from '../../hooks/useAddDialog'
import { useInlineEdit } from '../../hooks/useInlineEdit'
import { useQueryState } from '../../hooks/queryState'
import { translateSeedName } from '../../i18n/seedNames'
import { sortCategories } from './sortCategories'
import { StarterCategoriesPrompt } from './StarterCategoriesPrompt'
import { WRAP_ANYWHERE } from '../../components/layout/layoutSx'
import { PageSection } from '../../components/layout/PageSection'
import { LoadFailedNotice } from '../../components/feedback/LoadFailedNotice'

const TYPES = [
  { type: 'EXPENSE', labelKey: 'categories:typeExpense' },
  { type: 'INCOME', labelKey: 'categories:typeIncome' },
] as const

/** Both of a row's two end states share one grid cell, so every row is as tall as one with
 * buttons (issue #117). */
const STACKED_SX = {
  display: 'grid',
  justifyItems: 'end',
  alignItems: 'center',
  '& > *': { gridArea: '1 / 1' },
} as const

/**
 * The Categories tab of Settings (F002, F044): an Expense and an Income card, each with its own Add
 * button, inline rename and delete. Type is immutable after creation (PRD S5.1), so only the add
 * dialog picks it. A protected category ({@link isProtectedCategory}) reads "Built-in" in place of
 * the actions, since the backend rejects both with a 409.
 *
 * Responsive (F021): one data column, so each card holds a plain table at every size and rename
 * stays inline; the cards sit side by side from `md`.
 */
export function CategoriesPage() {
  const { t } = useTranslation(['categories', 'common'])
  const [error, setError] = useState<string | null>(null)
  const categoriesQuery = useCategories()
  const categories = categoriesQuery.data
  const categoriesState = useQueryState(categoriesQuery, setError)
  const createMutation = useCreateCategory()
  const renameMutation = useRenameCategory()
  const deleteMutation = useDeleteCategory()
  const sorted = useMemo(() => sortCategories(categories ?? []), [categories])

  const headingId = useId()
  const edit = useInlineEdit('')
  const { editingId, draft: editingName, setDraft: setEditingName, cancel: cancelEdit } = edit
  const saveAction = useAction(setError)

  const addAction = useAction(setError)
  const addDialog = useAddDialog<{ name: string; type: CategoryType }>({
    name: '',
    type: 'EXPENSE',
  })

  const deleteAction = useAction(setError)
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null)

  function showAddDialog(type: CategoryType) {
    addDialog.setDraft({ name: '', type })
    addDialog.show()
  }

  function closeAddDialog() {
    addDialog.close()
    setError(null)
  }

  async function handleAdd() {
    if (!addDialog.draft.name.trim()) return
    const added = await addAction.run(() =>
      createMutation.mutateAsync({
        name: addDialog.draft.name.trim(),
        type: addDialog.draft.type,
      }),
    )
    if (added) addDialog.close()
  }

  function startEdit(category: Category) {
    edit.start(category.id, category.name)
  }

  async function saveEdit(id: string) {
    if (!editingName.trim()) return
    if (await saveAction.run(() => renameMutation.mutateAsync({ id, name: editingName.trim() })))
      cancelEdit()
  }

  async function handleDelete(id: string) {
    setPendingDeleteId(id)
    await deleteAction.run(() => deleteMutation.mutateAsync(id))
    setPendingDeleteId(null)
  }

  // Clears the stale banner before retrying, so it doesn't outlive a successful retry.
  function retry() {
    setError(null)
    categoriesState.reload()
  }

  function renderRow(category: Category) {
    const isProtected = isProtectedCategory(category)
    return (
      <TableRow key={category.id}>
        <TableCell sx={{ pl: 0, ...WRAP_ANYWHERE }}>
          {editingId === category.id ? (
            <TextField
              size="small"
              value={editingName}
              onChange={(e) => setEditingName(e.target.value)}
              slotProps={{ htmlInput: { maxLength: CATEGORY_NAME_MAX_LENGTH } }}
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Enter') void saveEdit(category.id)
                if (e.key === 'Escape') cancelEdit()
              }}
            />
          ) : (
            translateSeedName('categories', category.name, t)
          )}
        </TableCell>
        <TableCell align="right" sx={{ pr: 0, width: '1%', whiteSpace: 'nowrap' }}>
          <Box sx={STACKED_SX}>
            {/* Rendered for a protected row too, to hold its height; `visibility: hidden` keeps
                them out of the accessibility tree and tab order. */}
            <Box
              sx={isProtected ? { visibility: 'hidden' } : undefined}
              aria-hidden={isProtected || undefined}
            >
              <InlineEditActions
                editing={editingId === category.id}
                onEdit={() => startEdit(category)}
                onSave={() => void saveEdit(category.id)}
                onCancel={cancelEdit}
                editLabel={t('common:actions.rename')}
              />
              {editingId !== category.id && (
                <IconButton
                  size="small"
                  aria-label={t('common:actions.delete')}
                  disabled={pendingDeleteId === category.id}
                  onClick={() => void handleDelete(category.id)}
                >
                  <DeleteIcon fontSize="small" />
                </IconButton>
              )}
            </Box>
            {isProtected && <Chip label={t('categories:builtIn')} size="small" />}
          </Box>
        </TableCell>
      </TableRow>
    )
  }

  return (
    <>
      {/* While the add dialog is open a save error shows inside it: this one sits behind it. */}
      <ErrorAlert message={addDialog.isOpen ? null : error} onDismiss={() => setError(null)} />

      {/* Issue #168: onboarding's category step can be missed (reload after step 1), so it is
          offered here whenever no regular category exists. */}
      {categories?.every(isProtectedCategory) && <StarterCategoriesPrompt />}

      {/* One notice for the list, not one per card. */}
      {categoriesState.loadError ? (
        <PageSection>
          <LoadFailedNotice message={categoriesState.loadError} onRetry={retry} />
        </PageSection>
      ) : (
        <Box
          sx={{
            display: 'grid',
            gap: 2,
            gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' },
          }}
        >
          {TYPES.map(({ type, labelKey }) => {
            const titleId = `${headingId}-${type}`
            const rows = sorted.filter((category) => category.type === type)
            return (
              <PageSection key={type} component="section" aria-labelledby={titleId}>
                <Stack
                  direction="row"
                  sx={{
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 1,
                    mb: 1,
                  }}
                >
                  <Typography id={titleId} variant="h6" component="h2">
                    {t(labelKey)}
                  </Typography>
                  <Button
                    variant="outlined"
                    startIcon={<AddIcon />}
                    aria-describedby={titleId}
                    onClick={() => showAddDialog(type)}
                  >
                    {t('categories:addButton')}
                  </Button>
                </Stack>
                <TableContainer>
                  <Table size="small" aria-labelledby={titleId}>
                    <DataTableBody state={categoriesState} columns={2} actionsColumn>
                      {categories && rows.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={2} align="center">
                            <Typography sx={{ color: 'text.secondary' }}>
                              {t('categories:emptyList')}
                            </Typography>
                          </TableCell>
                        </TableRow>
                      )}
                      {rows.map(renderRow)}
                    </DataTableBody>
                  </Table>
                </TableContainer>
              </PageSection>
            )
          })}
        </Box>
      )}

      <Typography variant="body2" sx={{ color: 'text.secondary', mt: 2, mb: 3 }}>
        {t('categories:footnote')}
      </Typography>

      <AddFormDialog
        open={addDialog.isOpen}
        title={t('categories:addDialogTitle')}
        error={error}
        onDismissError={() => setError(null)}
        busy={addAction.pending}
        canSubmit={!!addDialog.draft.name.trim()}
        onSubmit={() => void handleAdd()}
        onCancel={closeAddDialog}
      >
        <TextField
          label={t('common:actions.name')}
          size="small"
          value={addDialog.draft.name}
          onChange={(e) => addDialog.setDraft((prev) => ({ ...prev, name: e.target.value }))}
          slotProps={{ htmlInput: { maxLength: CATEGORY_NAME_MAX_LENGTH } }}
          autoFocus
          required
        />
        <Select
          size="small"
          value={addDialog.draft.type}
          onChange={(e) =>
            addDialog.setDraft((prev) => ({ ...prev, type: e.target.value as CategoryType }))
          }
        >
          <MenuItem value="EXPENSE">{t('categories:typeExpense')}</MenuItem>
          <MenuItem value="INCOME">{t('categories:typeIncome')}</MenuItem>
        </Select>
      </AddFormDialog>
    </>
  )
}
