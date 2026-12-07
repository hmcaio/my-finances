import { useTranslation } from 'react-i18next'
import { Box, Paper, Typography } from '@mui/material'
import type { BudgetReport } from '../../api/budgets/budgets'
import { FIGURE_SX, OVERLINE_SX } from '../../components/display/figureSx'
import { UsageBar } from '../../components/display/UsageBar'
import { WRAP_ANYWHERE } from '../../components/layout/layoutSx'
import { formatMoney } from '../../i18n/format'
import { useLocale } from '../../providers/locale/useLocale'

/** The month's budgeted spend against its caps and what is left, as the report totals them. */
export function BudgetOverviewCard({ totals }: { totals: BudgetReport['totals'] }) {
  const { t } = useTranslation('budgets')
  const { locale } = useLocale()
  const over = totals.remaining < 0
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
            {formatMoney(totals.actual, locale)}{' '}
            <Box component="span" sx={{ fontSize: 18, color: 'text.secondary' }}>
              / {formatMoney(totals.cap, locale)}
            </Box>
          </Typography>
        </div>
        <div>
          <Typography sx={OVERLINE_SX}>{t('overview.left')}</Typography>
          <Typography sx={{ ...figureSx, color: over ? 'error.main' : 'primary.main' }}>
            {formatMoney(totals.remaining, locale)}
          </Typography>
        </div>
      </Box>
      <UsageBar
        ratio={totals.cap > 0 ? totals.actual / totals.cap : 0}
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
