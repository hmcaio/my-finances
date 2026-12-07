import { useTranslation } from 'react-i18next'
import { Box, Paper, Typography } from '@mui/material'
import type { LedgerSummary as LedgerSummaryData } from '../../../api/ledger/ledger'
import { useLocale } from '../../../providers/locale/useLocale'
import { formatSignedMoney } from '../../../i18n/format'
import { WRAP_ANYWHERE } from '../../../components/layout/layoutSx'
import { FIGURE_SX, OVERLINE_SX } from '../../../components/display/figureSx'

interface LedgerSummaryProps {
  /** `undefined` until the first Ledger response has arrived. */
  summary: LedgerSummaryData | undefined
}

/**
 * Income, expense and net for the whole filtered scope (F037), as one card split in three (F045).
 * They come from the backend over every match, not from the visible rows, so they stay right when
 * the list is truncated. Transfers are excluded (PRD S5.5). The cells stack on a phone.
 */
export function LedgerSummary({ summary }: LedgerSummaryProps) {
  const { t } = useTranslation('ledger')
  const { locale } = useLocale()
  const figure = (value: number | undefined) =>
    value === undefined ? '—' : formatSignedMoney(value, locale)

  const items = [
    { key: 'income', value: summary?.income, color: 'primary.main' },
    // Spent money reads with a minus; the API's expense is the amount.
    { key: 'expense', value: summary && -summary.expense, color: 'error.main' },
    { key: 'net', value: summary?.net, color: 'text.primary', note: t('summary.noTransfers') },
  ] as const

  return (
    <Paper
      variant="outlined"
      role="group"
      aria-label={t('summary.aria')}
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' },
        overflow: 'hidden',
        mb: 3,
      }}
    >
      {items.map((item) => (
        <Box
          key={item.key}
          sx={{
            minWidth: 0,
            px: 2.5,
            py: 2,
            borderColor: 'divider',
            borderStyle: 'solid',
            borderWidth: 0,
            borderTopWidth: { xs: 1, sm: 0 },
            borderLeftWidth: { xs: 0, sm: 1 },
            '&:first-of-type': { borderWidth: 0 },
          }}
        >
          <Typography component="div" sx={OVERLINE_SX}>
            {t(`summary.${item.key}`)}
          </Typography>
          <Typography component="div" sx={{ ...FIGURE_SX, color: item.color, ...WRAP_ANYWHERE }}>
            {figure(item.value)}
          </Typography>
          {'note' in item && (
            <Typography variant="caption" component="div" sx={{ color: 'text.secondary' }}>
              {item.note}
            </Typography>
          )}
        </Box>
      ))}
    </Paper>
  )
}
