import { useTranslation } from 'react-i18next'
import { Box, Paper, Typography } from '@mui/material'
import type { BudgetReport } from '../../api/budgets/budgets'
import { FIGURE_SX, OVERLINE_SX } from '../../components/display/figureSx'
import { UsageBar } from '../../components/display/UsageBar'
import { WRAP_ANYWHERE } from '../../components/layout/layoutSx'
import { formatMoney } from '../../i18n/format'
import { useLocale } from '../../providers/locale/useLocale'

const DASH = '—'

/**
 * The month's budgeted spend against its caps and what is left, as the report totals them. It
 * keeps its place before the report arrives and in a month with no caps (dashes where there is
 * nothing to show), so the lines below do not move.
 */
export function BudgetOverviewCard({ totals }: { totals: BudgetReport['totals'] | undefined }) {
  const { t } = useTranslation('budgets')
  const { locale } = useLocale()
  const money = (value: number) => formatMoney(value, locale)
  // A cap is always positive, so a zero total is a month with none.
  const capped = totals !== undefined && totals.cap > 0
  const over = capped && totals.remaining < 0
  const figureSx = { ...FIGURE_SX, fontSize: 26, ...WRAP_ANYWHERE }

  return (
    <Paper variant="outlined" role="group" aria-label={t('overview.aria')} sx={{ p: 2.5 }}>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))',
          gap: 2,
          mb: 2,
        }}
      >
        <div>
          <Typography sx={OVERLINE_SX}>{t('overview.spent')}</Typography>
          <Typography sx={figureSx}>
            {totals ? money(totals.actual) : DASH}{' '}
            <Box component="span" sx={{ fontSize: 18, color: 'text.secondary' }}>
              / {capped ? money(totals.cap) : DASH}
            </Box>
          </Typography>
        </div>
        <div>
          <Typography sx={OVERLINE_SX}>{t('overview.left')}</Typography>
          <Typography sx={{ ...figureSx, color: over ? 'error.main' : 'primary.main' }}>
            {capped ? money(totals.remaining) : DASH}
          </Typography>
        </div>
      </Box>
      <UsageBar
        ratio={capped ? totals.actual / totals.cap : 0}
        color={over ? 'error' : 'primary'}
        height={12}
        aria-label={t('overview.usageAria')}
      />
      <Typography variant="caption" sx={{ display: 'block', mt: 1.5, color: 'text.secondary' }}>
        {t('overview.note')}
      </Typography>
    </Paper>
  )
}
