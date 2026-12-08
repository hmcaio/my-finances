import { useTranslation } from 'react-i18next'
import { Box, Skeleton, useTheme } from '@mui/material'
import type { Goal } from '../../../api/goals/goals'
import { useGoalProjection } from '../../../api/goals/goalsQueries'
import { fadeInSx } from '../../../components/feedback/fadeIn'
import { LoadFailedNotice } from '../../../components/feedback/LoadFailedNotice'
import { useQueryState } from '../../../hooks/queryState'
import { useDelayedFlag } from '../../../hooks/useDelayedFlag'
import { projectionBand } from '../lib/projectionBand'

/** The drawing's own units; the svg stretches them to the card's width. */
const SIZE = { width: 300, height: 70 }

interface GoalProjectionBandProps {
  goal: Goal
  behind: boolean
}

/**
 * The small chart of a goal card (PRD S6.17, F046): the pessimistic-to-optimistic area and the
 * base line against the dashed target amount. One projection request per card, the same query the
 * goal's own page reads.
 */
export function GoalProjectionBand({ goal, behind }: GoalProjectionBandProps) {
  const { t } = useTranslation('goals')
  const theme = useTheme()
  const query = useGoalProjection(goal.id)
  const { loading, loadError, reload } = useQueryState(query)
  const showSkeleton = useDelayedFlag(loading)

  if (loadError) return <LoadFailedNotice message={loadError} onRetry={reload} />
  if (!query.data) {
    // The space is held while loading, so the card does not jump when the band arrives.
    return (
      <Box sx={{ height: SIZE.height }}>
        {showSkeleton && <Skeleton variant="rounded" height={SIZE.height} />}
      </Box>
    )
  }

  const band = projectionBand(query.data.scenarios, goal.targetAmount, SIZE)
  const color = behind ? theme.palette.gold : theme.palette.primary.main
  return (
    <Box
      component="svg"
      viewBox={`0 0 ${SIZE.width} ${SIZE.height}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={t('card.bandAria', { name: goal.name })}
      sx={{ display: 'block', width: '100%', height: SIZE.height, ...fadeInSx }}
    >
      <line
        x1={0}
        x2={SIZE.width}
        y1={band.targetY}
        y2={band.targetY}
        stroke={theme.palette.text.secondary}
        strokeDasharray="4 4"
        vectorEffect="non-scaling-stroke"
      />
      <path d={band.area} fill={color} opacity={0.2} />
      <path
        d={band.base}
        fill="none"
        stroke={color}
        strokeWidth={2}
        vectorEffect="non-scaling-stroke"
      />
    </Box>
  )
}
