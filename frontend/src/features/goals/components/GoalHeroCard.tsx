import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, Paper, Stack, Typography } from '@mui/material'
import type { Goal } from '../../../api/goals/goals'
import { FIGURE_SX, OVERLINE_SX } from '../../../components/display/figureSx'
import { WRAP_ANYWHERE } from '../../../components/layout/layoutSx'
import { useIsMobile } from '../../../hooks/useBreakpointBand'
import { formatMoney, formatNumber } from '../../../i18n/format'
import { useLocale } from '../../../providers/locale/useLocale'
import { formatProgress } from '../lib/goalFormat'
import { goalStanding } from '../lib/goalStanding'
import { GoalChips } from './GoalChips'
import { GoalRing } from './GoalRing'
import { GoalStatusLine } from './GoalStatusLine'

/** The goal page's headline (F049): progress on one side, the plan's inputs on the other. */
export function GoalHeroCard({ goal }: { goal: Goal }) {
  const { t } = useTranslation('goals')
  const { locale } = useLocale()
  const phone = useIsMobile()
  const returnsId = useId()
  const { archived, lagging } = goalStanding(goal)
  const rate = (value: number) => formatNumber(value, locale, Number.isInteger(value) ? 0 : 2)
  const returns = [
    [t('form.returnPessimistic'), goal.returnPessimistic],
    [t('form.returnBase'), goal.returnBase],
    [t('form.returnOptimistic'), goal.returnOptimistic],
  ] as const

  return (
    <Paper component="section" variant="outlined" aria-label={goal.name} sx={{ p: 2.5, mb: 3 }}>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1fr) minmax(0, 340px)' },
          gap: 2.5,
        }}
      >
        <Stack direction="row" sx={{ alignItems: 'center', gap: { xs: 2, sm: 3 }, minWidth: 0 }}>
          <GoalRing
            name={goal.name}
            progressPercent={goal.progressPercent}
            behind={archived || lagging}
            size={phone ? 84 : 112}
            thickness={4}
          >
            <Typography component="span" sx={{ fontSize: { xs: 15, sm: 20 }, fontWeight: 800 }}>
              {formatProgress(goal.progressPercent, locale)}%
            </Typography>
          </GoalRing>
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={OVERLINE_SX}>{t('card.have')}</Typography>
            <Stack direction="row" sx={{ flexWrap: 'wrap', alignItems: 'baseline', columnGap: 1 }}>
              <Typography sx={{ ...FIGURE_SX, fontSize: { xs: 26, sm: 32 }, ...WRAP_ANYWHERE }}>
                {formatMoney(goal.allocatedValue, locale)}
              </Typography>
              <Typography sx={{ color: 'text.secondary', fontWeight: 600, ...WRAP_ANYWHERE }}>
                {t('hero.of', { amount: formatMoney(goal.targetAmount, locale) })}
              </Typography>
            </Stack>
            <Stack
              direction="row"
              sx={{
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 1,
                mt: 1,
                '& > p': { fontWeight: 600 },
              }}
            >
              <GoalChips goal={goal} />
              {!archived && <GoalStatusLine goal={goal} omitReached />}
            </Stack>
          </Box>
        </Stack>

        <Box
          sx={{
            minWidth: 0,
            borderColor: 'divider',
            borderStyle: 'solid',
            borderWidth: 0,
            borderTopWidth: { xs: 1, md: 0 },
            borderLeftWidth: { md: 1 },
            pt: { xs: 2, md: 0 },
            pl: { md: 3 },
          }}
        >
          <Box>
            <Typography sx={OVERLINE_SX}>{t('hero.plannedContribution')}</Typography>
            <Typography sx={{ ...FIGURE_SX, fontSize: 20, ...WRAP_ANYWHERE }}>
              {formatMoney(goal.plannedMonthlyContribution, locale)}
            </Typography>
          </Box>
          <Box role="group" aria-labelledby={returnsId} sx={{ mt: 1.5 }}>
            <Typography id={returnsId} sx={{ ...OVERLINE_SX, mb: 0.75 }}>
              {t('hero.returns')}
            </Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 1 }}>
              {returns.map(([label, value]) => (
                <Box
                  key={label}
                  sx={{ bgcolor: 'raised', borderRadius: 2, px: 1.25, py: 0.75, ...WRAP_ANYWHERE }}
                >
                  <Typography variant="caption" component="p" sx={{ color: 'text.secondary' }}>
                    {label}
                  </Typography>
                  <Typography sx={{ fontWeight: 700 }}>{rate(value)}%</Typography>
                </Box>
              ))}
            </Box>
          </Box>
        </Box>
      </Box>

      {goal.notes && (
        <Typography
          variant="body2"
          sx={{
            color: 'text.secondary',
            borderTop: 1,
            borderColor: 'divider',
            mt: 2,
            pt: 2,
            ...WRAP_ANYWHERE,
          }}
        >
          {goal.notes}
        </Typography>
      )}
    </Paper>
  )
}
