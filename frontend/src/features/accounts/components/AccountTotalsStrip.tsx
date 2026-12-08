import { useTranslation } from 'react-i18next'
import { Box, Paper, Typography } from '@mui/material'
import type { AccountGroupTotals } from '../../../api/accounts/accounts'
import { FIGURE_SX, OVERLINE_SX } from '../../../components/display/figureSx'
import { WRAP_ANYWHERE } from '../../../components/layout/layoutSx'
import { formatMoney } from '../../../i18n/format'
import { useLocale } from '../../../providers/locale/useLocale'

interface AccountTotalsStripProps {
  /** `undefined` until loaded, shown as a dash. */
  totals: AccountGroupTotals | undefined
  netWorth: number | undefined
}

/** The four headline figures of the accounts page (F045), each the API's (ADR 0038). */
export function AccountTotalsStrip({ totals, netWorth }: AccountTotalsStripProps) {
  const { t } = useTranslation('accounts')
  const { locale } = useLocale()
  const cells = [
    { key: 'cashAndBank', value: totals?.cashAndBank },
    { key: 'invested', value: totals?.investments },
    { key: 'owed', value: totals?.creditCardsOwed, color: 'error.main' },
    { key: 'netWorth', value: netWorth, color: 'primary.main', highlight: true },
  ] as const

  return (
    <Paper
      variant="outlined"
      role="group"
      aria-label={t('totals.aria')}
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', sm: 'repeat(auto-fit, minmax(200px, 1fr))' },
        overflow: 'hidden',
        mb: 3,
      }}
    >
      {cells.map((cell) => {
        const highlight = 'highlight' in cell
        return (
          <Box
            key={cell.key}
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
              ...(highlight && { bgcolor: 'brandSoft' }),
            }}
          >
            <Typography
              component="div"
              sx={{ ...OVERLINE_SX, ...(highlight && { color: 'primary.main' }) }}
            >
              {t(`totals.${cell.key}`)}
            </Typography>
            <Typography
              component="div"
              sx={{
                ...FIGURE_SX,
                color: 'color' in cell ? cell.color : 'text.primary',
                ...WRAP_ANYWHERE,
              }}
            >
              {cell.value === undefined ? '—' : formatMoney(cell.value, locale)}
            </Typography>
          </Box>
        )
      })}
    </Paper>
  )
}
