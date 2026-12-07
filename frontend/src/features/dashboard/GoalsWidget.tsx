import { useTranslation } from 'react-i18next'
import { Link as RouterLink } from 'react-router-dom'
import { Box, Button, CircularProgress, Link as MuiLink, Skeleton, Stack } from '@mui/material'
import { useGoalDashboard } from '../../api/goals/goalsQueries'
import { TitledCard } from '../../components/display/TitledCard'
import { fadeInSx } from '../../components/feedback/fadeIn'
import { LoadFailedNotice } from '../../components/feedback/LoadFailedNotice'
import { WRAP_ANYWHERE } from '../../components/layout/layoutSx'
import { useQueryState } from '../../hooks/queryState'
import { useDelayedFlag } from '../../hooks/useDelayedFlag'
import { useLocale } from '../../providers/locale/useLocale'
import { GoalStatusLine } from '../goals/components/GoalStatusLine'
import { barValue, formatProgress } from '../goals/lib/goalFormat'
import { goalStatusLine } from '../goals/lib/goalStatusLine'

type DashboardGoal = NonNullable<ReturnType<typeof useGoalDashboard>['data']>[number]

const RING_SIZE = 52

/**
 * The goals card of the dashboard (PRD S6.8, F039): every goal flagged "Show on dashboard", in the
 * goals list's order, each with a progress ring and one base-scenario status line. One request
 * serves the whole card; it renders nothing - not even its heading - when no goal is flagged.
 */
export function GoalsWidget() {
  const { t } = useTranslation('goals')
  const dashboardQuery = useGoalDashboard()
  const goals = dashboardQuery.data
  const { loading, loadError, reload } = useQueryState(dashboardQuery)
  const showSkeleton = useDelayedFlag(loading)

  if (goals?.length === 0) return null
  if (goals === undefined && !loadError && !showSkeleton) return null

  return (
    <TitledCard
      title={t('title')}
      action={
        <Button component={RouterLink} to="/goals" size="small">
          {t('viewAll')}
        </Button>
      }
    >
      {loadError && <LoadFailedNotice message={loadError} onRetry={reload} />}
      {goals === undefined && !loadError && (
        <Box role="status" aria-label={t('loading')}>
          {[0, 1].map((row) => (
            <Skeleton key={row} variant="text" sx={{ typography: 'body2' }} />
          ))}
        </Box>
      )}
      {goals && (
        <Box
          component="ul"
          sx={{
            listStyle: 'none',
            m: 0,
            p: 0,
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))',
            gap: 2,
            ...fadeInSx,
          }}
        >
          {goals.map((goal) => (
            <GoalTile key={goal.id} goal={goal} />
          ))}
        </Box>
      )}
    </TitledCard>
  )
}

function GoalTile({ goal }: { goal: DashboardGoal }) {
  const { t } = useTranslation('goals')
  const { locale } = useLocale()
  const behind = ['short', 'notWithin50Years'].includes(goalStatusLine(goal).kind)
  const ring = { size: RING_SIZE, thickness: 5, variant: 'determinate' } as const

  return (
    <Stack
      component="li"
      direction="row"
      sx={{
        alignItems: 'center',
        gap: 1.75,
        p: 1.75,
        borderRadius: '12px',
        bgcolor: 'background.default',
      }}
    >
      <Box sx={{ position: 'relative', flexShrink: 0, width: RING_SIZE, height: RING_SIZE }}>
        <CircularProgress {...ring} value={100} aria-hidden="true" sx={{ color: 'divider' }} />
        <CircularProgress
          {...ring}
          value={barValue(goal.progressPercent)}
          aria-label={t('progressAria', { name: goal.name })}
          sx={(theme) => ({
            position: 'absolute',
            inset: 0,
            color: behind ? theme.palette.gold : theme.palette.primary.main,
            '& circle': { strokeLinecap: 'round' },
          })}
        />
      </Box>
      <Box sx={{ minWidth: 0, color: 'text.secondary', typography: 'caption' }}>
        <Box sx={{ typography: 'body2', ...WRAP_ANYWHERE }}>
          <MuiLink
            component={RouterLink}
            to={`/goals/${goal.id}`}
            underline="hover"
            sx={{ color: 'text.primary', fontWeight: 600 }}
          >
            {goal.name}
          </MuiLink>
          {' · '}
          <span>{formatProgress(goal.progressPercent, locale)}%</span>
        </Box>
        <GoalStatusLine goal={goal} />
      </Box>
    </Stack>
  )
}
