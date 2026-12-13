import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Box,
  Button,
  Checkbox,
  FormControlLabel,
  Paper,
  Skeleton,
  Stack,
  Typography,
} from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import type { Goal } from '../../api/goals/goals'
import { useDeleteGoal, useGoals, useSetGoalShowOnDashboard } from '../../api/goals/goalsQueries'
import { NEUTRAL_BUTTON } from '../../components/display/cardSx'
import { ConfirmDialog } from '../../components/feedback/ConfirmDialog'
import { ErrorAlert } from '../../components/feedback/ErrorAlert'
import { fadeInSx } from '../../components/feedback/fadeIn'
import { LoadFailedNotice } from '../../components/feedback/LoadFailedNotice'
import { PageContainer } from '../../components/layout/PageContainer'
import { PageHeader } from '../../components/layout/PageHeader'
import { useQueryState } from '../../hooks/queryState'
import { useAction } from '../../hooks/useAction'
import { useDelayedFlag } from '../../hooks/useDelayedFlag'
import { GoalCard } from './components/GoalCard'
import { GoalForm } from './components/GoalForm'

/** The goal being created (`{}`), edited (`{ goal }`), or none (`null`: dialog closed). */
type FormTarget = { goal?: Goal } | null

/** The cards' columns: as many of at least 320px as fit, one on a phone. */
const GRID_SX = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 320px), 1fr))',
  gap: 2,
} as const

/**
 * The goals list (PRD S6.17, F039, F046): a grid of `GoalCard`s. Dated goals come first by date,
 * then dateless ones by name (the backend's order); archived goals only appear when asked for. Create and edit share `GoalForm`;
 * a goal opens its own page for the allocation editor and the projection.
 */
export function GoalsPage() {
  const { t } = useTranslation(['goals', 'common'])
  const [error, setError] = useState<string | null>(null)
  const [includeArchived, setIncludeArchived] = useState(false)
  const [formTarget, setFormTarget] = useState<FormTarget>(null)
  const [deleteTarget, setDeleteTarget] = useState<Goal | null>(null)
  const [togglingId, setTogglingId] = useState<string | null>(null)

  const goalsQuery = useGoals(includeArchived)
  const goals = goalsQuery.data
  const { loading, loadError, reload } = useQueryState(goalsQuery, setError)
  const showSkeleton = useDelayedFlag(loading)

  const toggleMutation = useSetGoalShowOnDashboard()
  const toggleAction = useAction(setError)
  const deleteMutation = useDeleteGoal()
  const deleteAction = useAction(setError)

  async function toggleDashboard(goal: Goal, showOnDashboard: boolean) {
    setTogglingId(goal.id)
    await toggleAction.run(() => toggleMutation.mutateAsync({ id: goal.id, showOnDashboard }))
    setTogglingId(null)
  }

  async function confirmDelete() {
    if (!deleteTarget) return
    if (await deleteAction.run(() => deleteMutation.mutateAsync(deleteTarget.id))) {
      setDeleteTarget(null)
    }
  }

  // `ask(goal)` opens the delete confirmation and `ask(null)` cancels it, both with a clean error.
  function askDelete(goal: Goal | null) {
    setError(null)
    setDeleteTarget(goal)
  }

  // Clears the stale banner before retrying, so it doesn't outlive a successful retry.
  function retry() {
    setError(null)
    reload()
  }

  return (
    <PageContainer>
      <PageHeader title={t('goals:title')} info={t('goals:description')}>
        {/* One group, so the header's space-between does not strand the checkbox mid-row. */}
        <Stack
          direction="row"
          sx={{ flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: 2 }}
        >
          <FormControlLabel
            control={
              <Checkbox
                size="small"
                checked={includeArchived}
                onChange={(e) => setIncludeArchived(e.target.checked)}
              />
            }
            label={t('goals:showArchived')}
            slotProps={{ typography: { variant: 'body2', sx: { color: 'text.secondary' } } }}
            sx={{ mr: 0 }}
          />
          <Button {...NEUTRAL_BUTTON} startIcon={<AddIcon />} onClick={() => setFormTarget({})}>
            {t('goals:newGoal')}
          </Button>
        </Stack>
      </PageHeader>

      {/* While the form is open a save error shows inside it: this one sits behind it. */}
      <ErrorAlert
        message={formTarget || deleteTarget ? null : error}
        onDismiss={() => setError(null)}
      />

      {loadError && <LoadFailedNotice message={loadError} onRetry={retry} />}
      {loading && showSkeleton && (
        <Box role="status" aria-label={t('goals:loading')} sx={GRID_SX}>
          <Skeleton variant="rounded" height={340} />
          <Skeleton variant="rounded" height={340} />
        </Box>
      )}

      {goals && goals.length === 0 && (
        <Paper variant="outlined" sx={{ p: 3, textAlign: 'center', ...fadeInSx }}>
          <Typography variant="h6" component="h2" gutterBottom>
            {t('goals:empty.title')}
          </Typography>
          <Typography sx={{ mb: 2, color: 'text.secondary' }}>{t('goals:empty.body')}</Typography>
          <Button variant="contained" onClick={() => setFormTarget({})}>
            {t('goals:empty.cta')}
          </Button>
        </Paper>
      )}

      {goals && goals.length > 0 && (
        <Box sx={fadeInSx}>
          <Box component="ul" sx={{ ...GRID_SX, listStyle: 'none', m: 0, p: 0 }}>
            {goals.map((goal) => (
              <GoalCard
                key={goal.id}
                goal={goal}
                toggling={togglingId === goal.id}
                onToggle={(show) => void toggleDashboard(goal, show)}
                onEdit={() => setFormTarget({ goal })}
                onDelete={() => askDelete(goal)}
              />
            ))}
          </Box>
          <Typography variant="caption" component="p" sx={{ color: 'text.secondary', mt: 2 }}>
            {t('goals:card.footnote')}
          </Typography>
        </Box>
      )}

      {formTarget && <GoalForm open goal={formTarget.goal} onClose={() => setFormTarget(null)} />}

      <ConfirmDialog
        open={deleteTarget !== null}
        title={t('goals:delete.title')}
        body={t('goals:delete.body', { name: deleteTarget?.name ?? '' })}
        confirmLabel={t('goals:delete.confirm')}
        consequence={t('common:confirm.consequence.deleteGoal')}
        danger
        loading={deleteAction.pending}
        error={error}
        onDismissError={() => setError(null)}
        onConfirm={() => void confirmDelete()}
        onCancel={() => askDelete(null)}
      />
    </PageContainer>
  )
}
