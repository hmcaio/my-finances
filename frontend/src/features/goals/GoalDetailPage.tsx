import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router-dom'
import { Alert, Box, Skeleton } from '@mui/material'
import { defaultErrorMessage } from '../../api/core/apiError'
import type { Goal } from '../../api/goals/goals'
import { useDeleteGoal, useGoal } from '../../api/goals/goalsQueries'
import { TitledCard } from '../../components/display/TitledCard'
import { ConfirmDialog } from '../../components/feedback/ConfirmDialog'
import { fadeInSx } from '../../components/feedback/fadeIn'
import { DetailHeader, DetailMenu } from '../../components/layout/DetailHeader'
import { PageContainer } from '../../components/layout/PageContainer'
import { UpLink } from '../../components/layout/UpLink'
import { useQueryState } from '../../hooks/queryState'
import { useAction } from '../../hooks/useAction'
import { useDelayedFlag } from '../../hooks/useDelayedFlag'
import { formatMonthYear } from '../../i18n/format'
import { useLocale } from '../../providers/locale/useLocale'
import { GoalAllocationEditor } from './components/GoalAllocationEditor'
import { GoalForm } from './components/GoalForm'
import { GoalHeroCard } from './components/GoalHeroCard'
import { GoalScenarioTable } from './components/GoalScenarioTable'
import { GoalTimelineChart } from './components/GoalTimelineChart'

/**
 * One goal (PRD S6.17, F039, F049): its headline card, one timeline chart of the progress history
 * and the projection with the per-scenario results table, and the allocation editor. The numbers are
 * estimates in today's money; each section fetches and fails on its own, so one failed read does
 * not blank the page.
 */
export function GoalDetailPage() {
  const { t } = useTranslation(['goals', 'common'])
  const { id } = useParams<{ id: string }>()
  const goalQuery = useGoal(id)
  const goal = goalQuery.data
  const { loading, loadError } = useQueryState(goalQuery, undefined, (err) =>
    defaultErrorMessage(err, { 404: t('goals:detail.notFound') }),
  )
  const showSkeleton = useDelayedFlag(loading)
  const back = { to: '/goals', label: t('common:nav.goals') }

  return (
    <PageContainer>
      {!goal && <UpLink {...back} />}

      {loadError && <Alert severity="error">{loadError}</Alert>}
      {loading && showSkeleton && (
        <Box role="status" aria-label={t('goals:loadingGoal')}>
          <Skeleton variant="text" width={280} sx={{ typography: 'h4' }} />
          <Skeleton variant="rounded" height={160} sx={{ mt: 2 }} />
        </Box>
      )}

      {goal && <GoalPage goal={goal} back={back} />}
    </PageContainer>
  )
}

function GoalPage({ goal, back }: { goal: Goal; back: { to: string; label: string } }) {
  const { t } = useTranslation(['goals', 'common'])
  const { locale } = useLocale()
  const navigate = useNavigate()
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const deleteMutation = useDeleteGoal()
  const deleteAction = useAction(setError)

  function askDelete(open: boolean) {
    setError(null)
    setDeleting(open)
  }

  async function confirmDelete() {
    if (await deleteAction.run(() => deleteMutation.mutateAsync(goal.id))) {
      navigate('/goals')
    }
  }

  return (
    <Box sx={fadeInSx}>
      <DetailHeader
        back={back}
        title={goal.name}
        subtitle={
          goal.targetDate
            ? t('goals:card.by', { date: formatMonthYear(goal.targetDate, locale) })
            : t('goals:noDate')
        }
        actions={
          <DetailMenu
            label={t('goals:detail.actions', { name: goal.name })}
            items={[
              { label: t('common:actions.edit'), onClick: () => setEditing(true) },
              { label: t('common:actions.delete'), onClick: () => askDelete(true), danger: true },
            ]}
          />
        }
      />
      <GoalHeroCard goal={goal} />

      <TitledCard title={t('goals:detail.timelineHeading')} sx={{ mb: 3 }}>
        <GoalTimelineChart goal={goal} />
        <Box sx={{ mt: 2 }}>
          <GoalScenarioTable goal={goal} />
        </Box>
      </TitledCard>

      <TitledCard title={t('goals:detail.allocationHeading')} sx={{ mb: 3 }}>
        <GoalAllocationEditor goal={goal} />
      </TitledCard>

      {editing && <GoalForm open goal={goal} onClose={() => setEditing(false)} />}
      <ConfirmDialog
        open={deleting}
        title={t('goals:delete.title')}
        body={t('goals:delete.body', { name: goal.name })}
        confirmLabel={t('goals:delete.confirm')}
        consequence={t('common:confirm.consequence.deleteGoal')}
        danger
        loading={deleteAction.pending}
        error={error}
        onDismissError={() => setError(null)}
        onConfirm={() => void confirmDelete()}
        onCancel={() => askDelete(false)}
      />
    </Box>
  )
}
