import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Stack, Typography } from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import { useAccounts } from '../../api/accounts/accountsQueries'
import { useCategories } from '../../api/categories/categoriesQueries'
import type { RecurringTemplate } from '../../api/recurringTemplates/recurringTemplates'
import {
  useCreateRecurringTemplate,
  useReactivateRecurringTemplate,
  useRecurringTemplates,
  useSetRecurringTemplateCap,
  useStopRecurringTemplate,
} from '../../api/recurringTemplates/recurringTemplatesQueries'
import { NEUTRAL_BUTTON } from '../../components/display/cardSx'
import { AddFormDialog } from '../../components/feedback/AddFormDialog'
import { ErrorAlert } from '../../components/feedback/ErrorAlert'
import { FormDialog } from '../../components/feedback/FormDialog'
import { FormGrid } from '../../components/feedback/ResponsiveDialog'
import { PageContainer } from '../../components/layout/PageContainer'
import { PageHeader } from '../../components/layout/PageHeader'
import { combineLoadState, useQueryState } from '../../hooks/queryState'
import { useAction } from '../../hooks/useAction'
import { useAddDialog } from '../../hooks/useAddDialog'
import { translateSeedName } from '../../i18n/seedNames'
import { useLocale } from '../../providers/locale/useLocale'
import { currentMonth, today } from '../../utils/localDate'
import { nameLookup } from '../../utils/nameLookup'
import { MonthStrip, type MonthStripTemplate } from './components/MonthStrip'
import { PendingOccurrencesWidget } from './PendingOccurrencesWidget'
import { RecurringTemplateCreateFields } from './RecurringTemplateCreateFields'
import { RecurringTemplateEditFields } from './RecurringTemplateEditFields'
import {
  EMPTY_RECURRING_TEMPLATE_CREATE_FORM,
  isRecurringTemplateEditValid,
} from './recurringTemplateEdit'
import { sortRecurringTemplates } from './recurringTemplateSort'
import { RecurringTemplatesTable } from './RecurringTemplatesTable'

/**
 * Recurring screen (F007, redrawn by F045): what is waiting to be confirmed first, then the current
 * month as a strip of the active templates' days, then the templates with their amount/day edit and
 * stop/reactivate. A new version takes effect from the current month forward.
 */
export function RecurringTemplatesPage() {
  const { t } = useTranslation(['recurringTemplates', 'common'])
  const { locale } = useLocale()
  const [error, setError] = useState<string | null>(null)
  const categoriesQuery = useCategories()
  const categories = categoriesQuery.data
  const categoriesState = useQueryState(categoriesQuery, setError)
  const accountsQuery = useAccounts()
  const accounts = accountsQuery.data
  const accountsState = useQueryState(accountsQuery, setError)
  const templatesQuery = useRecurringTemplates()
  const templates = templatesQuery.data
  const templatesState = useQueryState(templatesQuery, setError)
  const createMutation = useCreateRecurringTemplate()
  const capMutation = useSetRecurringTemplateCap()
  const stopMutation = useStopRecurringTemplate()
  const reactivateMutation = useReactivateRecurringTemplate()

  const addDialog = useAddDialog(EMPTY_RECURRING_TEMPLATE_CREATE_FORM)
  const createForm = addDialog.draft
  const setCreateForm = addDialog.setDraft
  const createAction = useAction(setError)

  const [editTarget, setEditTarget] = useState<RecurringTemplate | null>(null)
  const [editDraft, setEditDraft] = useState({ amount: '', dayOfMonth: '' })
  const capAction = useAction(setError)

  const toggleAction = useAction(setError)
  const [togglingId, setTogglingId] = useState<string | null>(null)

  const categoryName = useMemo(
    () => nameLookup(categories ?? [], (c) => translateSeedName('categories', c.name, t)),
    [categories, t],
  )
  const accountName = useMemo(() => nameLookup(accounts ?? [], (a) => a.name), [accounts])
  const sortedTemplates = useMemo(
    () => templates && sortRecurringTemplates(templates, locale),
    [templates, locale],
  )
  // An investment account takes no recurring templates (money moves through transfers, F008), so
  // the form never offers one.
  const templateAccounts = useMemo(
    () => (accounts ?? []).filter((a) => a.type !== 'INVESTMENT'),
    [accounts],
  )
  // Nor the fuel or dividend category: a fill-up's details (F024, issue #92) and a dividend's
  // holding (issue #321) have nowhere to live on a template.
  const templateCategories = useMemo(
    () => (categories ?? []).filter((c) => !c.fuelCategory && !c.dividendCategory),
    [categories],
  )

  function isCreateFormValid() {
    return (
      createForm.categoryId !== '' &&
      createForm.accountId !== '' &&
      createForm.description.trim() !== '' &&
      isRecurringTemplateEditValid(createForm.amount, createForm.dayOfMonth)
    )
  }

  function closeAddDialog() {
    addDialog.close()
    setError(null)
  }

  async function handleCreate() {
    if (!isCreateFormValid()) return
    const created = await createAction.run(() =>
      createMutation.mutateAsync({
        categoryId: createForm.categoryId,
        accountId: createForm.accountId,
        description: createForm.description.trim(),
        amount: Number(createForm.amount),
        dayOfMonth: Number(createForm.dayOfMonth),
        effectiveFrom: currentMonth(),
      }),
    )
    if (created) addDialog.close()
  }

  function startEdit(template: RecurringTemplate) {
    setEditDraft({
      amount: template.currentAmount !== null ? String(template.currentAmount) : '',
      dayOfMonth: template.currentDayOfMonth !== null ? String(template.currentDayOfMonth) : '',
    })
    setEditTarget(template)
  }

  function closeEdit() {
    setEditTarget(null)
    setError(null)
  }

  async function saveEdit() {
    if (editTarget === null) return
    const saved = await capAction.run(() =>
      capMutation.mutateAsync({
        id: editTarget.id,
        amount: Number(editDraft.amount),
        dayOfMonth: Number(editDraft.dayOfMonth),
        effectiveFrom: currentMonth(),
      }),
    )
    if (saved) setEditTarget(null)
  }

  async function toggleActive(template: RecurringTemplate) {
    setTogglingId(template.id)
    await toggleAction.run(() =>
      template.active
        ? stopMutation.mutateAsync(template.id)
        : reactivateMutation.mutateAsync(template.id),
    )
    setTogglingId(null)
  }

  // One load state for the table plus the lookup lists behind its names: rows show only once every
  // name can be resolved. Retry clears the stale banner and reloads what failed.
  const tableState = combineLoadState(categoriesState, accountsState, templatesState)
  function retry() {
    setError(null)
    tableState.reload()
  }

  const isIncome = (categoryId: string) =>
    categories?.find((c) => c.id === categoryId)?.type === 'INCOME'
  const stripTemplates: MonthStripTemplate[] | undefined =
    categories &&
    templates?.flatMap((template) =>
      template.active && template.currentDayOfMonth !== null
        ? [
            {
              id: template.id,
              description: template.description,
              dayOfMonth: template.currentDayOfMonth,
              kind: isIncome(template.categoryId) ? 'income' : 'bill',
            },
          ]
        : [],
    )

  return (
    <PageContainer>
      <PageHeader title={t('recurringTemplates:title')} info={t('recurringTemplates:description')}>
        <Button {...NEUTRAL_BUTTON} startIcon={<AddIcon />} onClick={addDialog.show}>
          {t('recurringTemplates:addButton')}
        </Button>
      </PageHeader>

      {/* While a dialog is open a save error shows inside it: this one sits behind it. */}
      <ErrorAlert
        message={addDialog.isOpen || editTarget !== null ? null : error}
        onDismiss={() => setError(null)}
      />

      <Stack sx={{ gap: { xs: 2, sm: 3 } }}>
        <PendingOccurrencesWidget variant="block" />
        {stripTemplates && (
          <MonthStrip month={currentMonth()} today={today()} templates={stripTemplates} />
        )}
        <RecurringTemplatesTable
          templates={sortedTemplates}
          state={tableState}
          onRetry={retry}
          categoryName={categoryName}
          accountName={accountName}
          isIncome={isIncome}
          togglingId={togglingId}
          onEdit={startEdit}
          onToggle={(template) => void toggleActive(template)}
        />
      </Stack>

      <AddFormDialog
        open={addDialog.isOpen}
        title={t('recurringTemplates:addDialogTitle')}
        error={error}
        onDismissError={() => setError(null)}
        busy={createAction.pending}
        canSubmit={isCreateFormValid()}
        onSubmit={() => void handleCreate()}
        onCancel={closeAddDialog}
      >
        <RecurringTemplateCreateFields
          form={createForm}
          setForm={setCreateForm}
          categories={templateCategories}
          accounts={templateAccounts}
        />
      </AddFormDialog>

      <FormDialog
        open={editTarget !== null}
        title={`${t('recurringTemplates:editDialogTitle')} — ${editTarget?.description ?? ''}`}
        onClose={closeEdit}
        onSubmit={() => void saveEdit()}
        canSubmit={isRecurringTemplateEditValid(editDraft.amount, editDraft.dayOfMonth)}
        busy={capAction.pending}
        submitLabel={t('recurringTemplates:saveCapAction')}
        error={error}
        onDismissError={() => setError(null)}
      >
        {editTarget && (
          <Typography variant="body2" sx={{ mb: 2, color: 'text.secondary' }}>
            {`${categoryName(editTarget.categoryId)} · ${accountName(editTarget.accountId)}`}
          </Typography>
        )}
        <FormGrid columns={1}>
          <RecurringTemplateEditFields
            amount={editDraft.amount}
            dayOfMonth={editDraft.dayOfMonth}
            onAmountChange={(amount) => setEditDraft((d) => ({ ...d, amount }))}
            onDayOfMonthChange={(dayOfMonth) => setEditDraft((d) => ({ ...d, dayOfMonth }))}
          />
        </FormGrid>
      </FormDialog>
    </PageContainer>
  )
}
