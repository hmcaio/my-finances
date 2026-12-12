import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Box,
  Button,
  MenuItem,
  Paper,
  Select,
  Skeleton,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import type { Budget } from '../../api/budgets/budgets'
import {
  useBudgetReport,
  useBudgets,
  useCreateBudget,
  useSetBudgetCap,
  useStopBudget,
} from '../../api/budgets/budgetsQueries'
import { useCategories } from '../../api/categories/categoriesQueries'
import { NEUTRAL_BUTTON } from '../../components/display/cardSx'
import { AddFormDialog } from '../../components/feedback/AddFormDialog'
import { ConfirmDialog } from '../../components/feedback/ConfirmDialog'
import { ErrorAlert } from '../../components/feedback/ErrorAlert'
import { fadeInSx } from '../../components/feedback/fadeIn'
import { FormDialog } from '../../components/feedback/FormDialog'
import { LoadFailedNotice } from '../../components/feedback/LoadFailedNotice'
import { FormGrid } from '../../components/feedback/ResponsiveDialog'
import { MonthNavigator } from '../../components/inputs/MonthNavigator'
import { VISUALLY_HIDDEN_SX } from '../../components/layout/layoutSx'
import { PageContainer } from '../../components/layout/PageContainer'
import { PageHeader } from '../../components/layout/PageHeader'
import { combineLoadState, useQueryState } from '../../hooks/queryState'
import { useAction } from '../../hooks/useAction'
import { useAddDialog } from '../../hooks/useAddDialog'
import { useDelayedFlag } from '../../hooks/useDelayedFlag'
import { formatMonthYear } from '../../i18n/format'
import { translateSeedName } from '../../i18n/seedNames'
import { useLocale } from '../../providers/locale/useLocale'
import { currentMonth } from '../../utils/localDate'
import { nameLookup } from '../../utils/nameLookup'
import { BudgetCapField } from './BudgetEditFields'
import { isBudgetCapValid } from './budgetEdit'
import { BudgetOverviewCard } from './BudgetOverviewCard'
import { BudgetVsActualReport } from './BudgetVsActualReport'
import { StoppedBudgets } from './StoppedBudgets'
import { sortByName } from '../../utils/sortByName'

/**
 * Budgets screen (F006, redrawn by F045): the shown month's overview, one line per budgeted
 * category, and the stopped budgets folded below. Editing a cap or adding a budget always takes
 * effect from the current month forward (PRD S5.6), whatever month is shown, so neither form has an
 * effective-month picker. A line's edit dialog also stops the budget (issue #61, confirmed); a
 * stopped one is resumed by a normal cap edit and stays out of the add picker, since the category
 * already has its budget row.
 */
export function BudgetsPage() {
  const { t } = useTranslation(['budgets', 'common'])
  const { locale } = useLocale()
  const [error, setError] = useState<string | null>(null)
  const categoriesQuery = useCategories()
  const categories = categoriesQuery.data
  const categoriesState = useQueryState(categoriesQuery, setError)
  const budgetsQuery = useBudgets()
  const budgets = budgetsQuery.data
  const budgetsState = useQueryState(budgetsQuery, setError)
  const [month, setMonth] = useState(currentMonth())
  const report = useBudgetReport(month).data
  const createMutation = useCreateBudget()
  const capMutation = useSetBudgetCap()
  const stopMutation = useStopBudget()

  const addAction = useAction(setError)
  const addDialog = useAddDialog({ categoryId: '', cap: '' })
  const [editTarget, setEditTarget] = useState<Budget | null>(null)
  const [editCap, setEditCap] = useState('')
  const capAction = useAction(setError)
  const [stopTarget, setStopTarget] = useState<Budget | null>(null)
  const stopAction = useAction(setError)

  const categoryName = useMemo(
    () => nameLookup(categories ?? [], (c) => translateSeedName('categories', c.name, t)),
    [categories, t],
  )

  const unbudgetedExpenseCategories = useMemo(() => {
    const budgetedCategoryIds = new Set((budgets ?? []).map((b) => b.categoryId))
    return (categories ?? []).filter((c) => c.type === 'EXPENSE' && !budgetedCategoryIds.has(c.id))
  }, [categories, budgets])

  function closeAddDialog() {
    addDialog.close()
    setError(null)
  }

  async function handleAdd() {
    if (!addDialog.draft.categoryId || !isBudgetCapValid(addDialog.draft.cap)) return
    const added = await addAction.run(() =>
      createMutation.mutateAsync({
        categoryId: addDialog.draft.categoryId,
        monthlyCap: Number(addDialog.draft.cap),
        effectiveFrom: currentMonth(),
      }),
    )
    if (added) addDialog.close()
  }

  function startEdit(budget: Budget) {
    setEditCap(budget.currentCap !== null ? String(budget.currentCap) : '')
    setEditTarget(budget)
  }

  function closeEdit() {
    setEditTarget(null)
    setError(null)
  }

  async function saveCap() {
    if (editTarget === null) return
    const saved = await capAction.run(() =>
      capMutation.mutateAsync({
        id: editTarget.id,
        monthlyCap: Number(editCap),
        effectiveFrom: currentMonth(),
      }),
    )
    if (saved) setEditTarget(null)
  }

  async function handleStop() {
    if (stopTarget === null) return
    const stopped = await stopAction.run(() =>
      stopMutation.mutateAsync({ id: stopTarget.id, effectiveFrom: currentMonth() }),
    )
    if (stopped) setStopTarget(null)
  }

  function cancelStop() {
    setStopTarget(null)
    setError(null)
  }

  // Lines and stopped budgets name categories, so both lists load before either shows.
  const pageState = combineLoadState(categoriesState, budgetsState)
  const showSkeleton = useDelayedFlag(pageState.loading)
  function retry() {
    setError(null)
    pageState.reload()
  }

  function content() {
    if (pageState.loading) {
      return showSkeleton ? (
        <Box aria-busy="true">
          <Box component="span" sx={VISUALLY_HIDDEN_SX}>
            {t('common:loading')}
          </Box>
          <Skeleton variant="rounded" height={240} />
        </Box>
      ) : null
    }
    if (pageState.loadError || budgets === undefined) {
      return pageState.loadError ? (
        <Paper variant="outlined" sx={{ p: 2.5 }}>
          <LoadFailedNotice message={pageState.loadError} onRetry={retry} />
        </Paper>
      ) : null
    }
    if (budgets.length === 0) {
      return (
        <Paper variant="outlined" sx={{ p: 2.5 }}>
          <Typography align="center" sx={{ color: 'text.secondary' }}>
            {t('budgets:emptyList')}
          </Typography>
        </Paper>
      )
    }
    return (
      <Stack sx={{ gap: { xs: 2, sm: 3 }, ...fadeInSx }}>
        <BudgetOverviewCard totals={report?.totals} />
        <BudgetVsActualReport
          month={month}
          onEdit={(line) => {
            const budget = budgets.find((b) => b.categoryId === line.categoryId)
            if (budget) startEdit(budget)
          }}
        />
        <StoppedBudgets
          budgets={sortByName(
            budgets.filter((b) => b.stopped),
            (b) => categoryName(b.categoryId),
            locale,
          )}
          categoryName={categoryName}
          onResume={startEdit}
        />
      </Stack>
    )
  }

  const since = editTarget && !editTarget.stopped ? editTarget.currentCapEffectiveFrom : null

  return (
    <PageContainer>
      <PageHeader title={t('budgets:title')} info={t('budgets:description')}>
        <Stack direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
          <MonthNavigator label={t('budgets:monthLabel')} value={month} onChange={setMonth} />
          <Button {...NEUTRAL_BUTTON} startIcon={<AddIcon />} onClick={addDialog.show}>
            {t('budgets:addButton')}
          </Button>
        </Stack>
      </PageHeader>

      {/* While a dialog is open a save error shows inside it: this one sits behind it. */}
      <ErrorAlert
        message={addDialog.isOpen || editTarget !== null || stopTarget !== null ? null : error}
        onDismiss={() => setError(null)}
      />

      {content()}

      <AddFormDialog
        open={addDialog.isOpen}
        title={t('budgets:addDialogTitle')}
        error={error}
        onDismissError={() => setError(null)}
        busy={addAction.pending}
        canSubmit={addDialog.draft.categoryId !== '' && isBudgetCapValid(addDialog.draft.cap)}
        onSubmit={() => void handleAdd()}
        onCancel={closeAddDialog}
        afterFields={
          <>
            {unbudgetedExpenseCategories.length === 0 && categories !== undefined && (
              <Typography variant="body2" sx={{ mt: 1, color: 'text.secondary' }}>
                {t('budgets:everyExpenseBudgeted')}
              </Typography>
            )}
          </>
        }
      >
        <Select
          size="small"
          displayEmpty
          required
          autoFocus
          value={addDialog.draft.categoryId}
          onChange={(e) => addDialog.setDraft((prev) => ({ ...prev, categoryId: e.target.value }))}
          aria-label={t('budgets:categoryLabel')}
        >
          <MenuItem value="" disabled>
            {`${t('budgets:categoryLabel')} *`}
          </MenuItem>
          {unbudgetedExpenseCategories.map((c) => (
            <MenuItem key={c.id} value={c.id}>
              {translateSeedName('categories', c.name, t)}
            </MenuItem>
          ))}
        </Select>
        <TextField
          label={t('budgets:monthlyCapLabel')}
          type="number"
          size="small"
          required
          value={addDialog.draft.cap}
          onChange={(e) => addDialog.setDraft((prev) => ({ ...prev, cap: e.target.value }))}
          slotProps={{ htmlInput: { step: '0.01', min: '0.01' } }}
        />
      </AddFormDialog>

      <FormDialog
        open={editTarget !== null}
        title={`${t(
          editTarget?.stopped ? 'budgets:resumeBudgetAction' : 'budgets:editBudgetCapTitle',
        )} — ${editTarget ? categoryName(editTarget.categoryId) : ''}`}
        onClose={closeEdit}
        onSubmit={() => void saveCap()}
        canSubmit={isBudgetCapValid(editCap)}
        busy={capAction.pending}
        submitLabel={t(
          editTarget?.stopped ? 'budgets:resumeWithCapAction' : 'budgets:saveCapAction',
        )}
        error={error}
        onDismissError={() => setError(null)}
        extraActions={
          editTarget &&
          !editTarget.stopped && (
            <Button
              color="error"
              disabled={capAction.pending}
              onClick={() => {
                setStopTarget(editTarget)
                closeEdit()
              }}
            >
              {t('budgets:stopBudgetAction')}
            </Button>
          )
        }
      >
        <FormGrid columns={1}>
          <BudgetCapField value={editCap} onChange={setEditCap} autoFocus />
        </FormGrid>
        {since && (
          <Typography variant="caption" sx={{ display: 'block', mt: 1, color: 'text.secondary' }}>
            {t('budgets:currentCapSince', { month: formatMonthYear(since, locale) })}
          </Typography>
        )}
      </FormDialog>

      <ConfirmDialog
        open={stopTarget !== null}
        title={t('budgets:stop.title', {
          category: stopTarget ? categoryName(stopTarget.categoryId) : '',
        })}
        body={t('budgets:stop.body')}
        confirmLabel={t('budgets:stop.confirmLabel')}
        loading={stopAction.pending}
        error={error}
        onDismissError={() => setError(null)}
        onConfirm={() => void handleStop()}
        onCancel={cancelStop}
      />
    </PageContainer>
  )
}
