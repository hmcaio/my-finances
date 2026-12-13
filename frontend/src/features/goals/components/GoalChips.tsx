import { useTranslation } from 'react-i18next'
import { Chip } from '@mui/material'
import type { Goal } from '../../../api/goals/goals'
import { toneSx } from '../../../components/display/toneSx'
import { goalStanding } from '../lib/goalStanding'

/** The chips of a goal: its status when not active, "Target reached", and the verdict. */
export function GoalChips({ goal }: { goal: Goal }) {
  const { t } = useTranslation('goals')
  const { archived, short, outOfReach } = goalStanding(goal)
  return (
    <>
      {goal.status !== 'ACTIVE' && (
        <Chip size="small" label={t(`status.${goal.status}`)} sx={toneSx('grey')} />
      )}
      {goal.targetReached && <Chip size="small" label={t('targetReached')} sx={toneSx('teal')} />}
      {/* Neither chip fits beside "Not reached within 50 years". */}
      {!archived && !outOfReach && (
        <Chip
          size="small"
          label={short ? t('card.short') : t('card.onTrack')}
          sx={toneSx(short ? 'gold' : 'teal')}
        />
      )}
    </>
  )
}
