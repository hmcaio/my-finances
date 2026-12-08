import { useTranslation } from 'react-i18next'
import { Link as RouterLink } from 'react-router-dom'
import {
  Box,
  Chip,
  FormControlLabel,
  IconButton,
  Link as MuiLink,
  Paper,
  Stack,
  Switch,
  Typography,
} from '@mui/material'
import DeleteIcon from '@mui/icons-material/Delete'
import EditIcon from '@mui/icons-material/Edit'
import type { Goal } from '../../../api/goals/goals'
import { CARD_TITLE_SX } from '../../../components/display/cardSx'
import { OVERLINE_SX } from '../../../components/display/figureSx'
import { toneSx } from '../../../components/display/toneSx'
import { SECTION_PADDING, WRAP_ANYWHERE } from '../../../components/layout/layoutSx'
import { formatDate, formatMoney } from '../../../i18n/format'
import { useLocale } from '../../../providers/locale/useLocale'
import { formatProgress } from '../lib/goalFormat'
import { goalStatusLine } from '../lib/goalStatusLine'
import { GoalProjectionBand } from './GoalProjectionBand'
import { GoalRing } from './GoalRing'
import { GoalStatusLine } from './GoalStatusLine'

/** A plain `YYYY-MM-DD` date shown as its month: formatted in UTC so it never shifts. */
const MONTH_OPTIONS: Intl.DateTimeFormatOptions = {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
}

export interface GoalCardProps {
  goal: Goal
  toggling: boolean
  onToggle: (show: boolean) => void
  onEdit: () => void
  onDelete: () => void
}

/**
 * One goal on the goals page (PRD S6.17, F046): its progress ring, what it has, aims for and gets
 * a month, whether it is on track, the projection band and the "Show on dashboard" switch. An
 * archived goal is out of use, so it gets no estimate (chip, line or band).
 */
export function GoalCard({ goal, toggling, onToggle, onEdit, onDelete }: GoalCardProps) {
  const { t } = useTranslation('goals')
  const { locale } = useLocale()
  const archived = goal.status === 'ARCHIVED'
  // A surplus is a shortfall of zero or less, which the status line already calls on track.
  const { kind } = goalStatusLine(goal)
  const short = !goal.targetReached && kind === 'short'
  const outOfReach = !goal.targetReached && kind === 'notWithin50Years'
  // Gold, as on the dashboard.
  const lagging = short || outOfReach
  const behind = archived || lagging
  // Neither chip fits beside "Not reached within 50 years".
  const hasVerdict = !archived && !outOfReach

  const figures = [
    [t('card.have'), goal.allocatedValue],
    [t('card.target'), goal.targetAmount],
    [t('card.monthly'), goal.plannedMonthlyContribution],
  ] as const

  return (
    <Paper
      component="li"
      variant="outlined"
      sx={{
        p: SECTION_PADDING,
        minWidth: 0,
        display: 'grid',
        alignContent: 'start',
        gridTemplateColumns: 'minmax(0, 1fr)',
        gap: 2,
      }}
    >
      <Box>
        <Stack direction="row" sx={{ alignItems: 'center', gap: 1 }}>
          <Typography component="h2" sx={{ ...CARD_TITLE_SX, ...WRAP_ANYWHERE, flexGrow: 1 }}>
            <MuiLink
              component={RouterLink}
              to={`/goals/${goal.id}`}
              underline="hover"
              sx={{ color: 'text.primary' }}
            >
              {goal.name}
            </MuiLink>
          </Typography>
          <IconButton size="small" aria-label={t('editAria', { name: goal.name })} onClick={onEdit}>
            <EditIcon fontSize="small" />
          </IconButton>
          <IconButton
            size="small"
            aria-label={t('deleteAria', { name: goal.name })}
            onClick={onDelete}
          >
            <DeleteIcon fontSize="small" />
          </IconButton>
        </Stack>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {goal.targetDate
            ? t('card.by', { date: formatDate(goal.targetDate, locale, MONTH_OPTIONS) })
            : t('noDate')}
        </Typography>
        {goal.notes && (
          <Typography variant="body2" sx={{ ...WRAP_ANYWHERE, color: 'text.secondary' }}>
            {goal.notes}
          </Typography>
        )}
        <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap', mt: 1 }}>
          {goal.status !== 'ACTIVE' && (
            <Chip size="small" label={t(`status.${goal.status}`)} sx={toneSx('grey')} />
          )}
          {goal.targetReached && (
            <Chip size="small" label={t('targetReached')} sx={toneSx('teal')} />
          )}
          {hasVerdict && (
            <Chip
              size="small"
              label={short ? t('card.short') : t('card.onTrack')}
              sx={toneSx(short ? 'gold' : 'teal')}
            />
          )}
        </Stack>
      </Box>

      <Stack direction="row" sx={{ gap: 2, alignItems: 'center' }}>
        <GoalRing
          name={goal.name}
          progressPercent={goal.progressPercent}
          behind={behind}
          size={84}
          thickness={4}
        >
          <Typography component="span" sx={{ fontSize: 15, fontWeight: 700 }}>
            {formatProgress(goal.progressPercent, locale)}%
          </Typography>
        </GoalRing>
        {/* Sized by content, so a long amount takes its own line instead of breaking apart. */}
        <Stack
          component="dl"
          direction="row"
          sx={{ flex: 1, minWidth: 0, m: 0, flexWrap: 'wrap', gap: 1.5 }}
        >
          {figures.map(([label, value]) => (
            <Box key={label} sx={{ flex: '1 0 auto', minWidth: 92, maxWidth: '100%' }}>
              <Box component="dt" sx={OVERLINE_SX}>
                {label}
              </Box>
              <Box component="dd" sx={{ m: 0, fontWeight: 700, ...WRAP_ANYWHERE }}>
                {formatMoney(value, locale)}
              </Box>
            </Box>
          ))}
        </Stack>
      </Stack>

      {!archived && (
        <>
          <GoalProjectionBand goal={goal} behind={lagging} />
          <Box sx={{ '& > p': { fontWeight: 600 } }}>
            <GoalStatusLine goal={goal} omitReached />
          </Box>
        </>
      )}

      <Box sx={{ borderTop: 1, borderColor: 'divider', pt: 1 }}>
        <FormControlLabel
          control={
            <Switch
              size="small"
              checked={goal.showOnDashboard}
              disabled={archived || toggling}
              onChange={(e) => onToggle(e.target.checked)}
              slotProps={{ input: { 'aria-label': t('showOnDashboardAria', { name: goal.name }) } }}
            />
          }
          label={t('showOnDashboard')}
          slotProps={{ typography: { variant: 'body2' } }}
          sx={{ gap: 1, ml: 0 }}
        />
      </Box>
    </Paper>
  )
}
