import { useTranslation } from 'react-i18next'
import { Stack, Typography } from '@mui/material'
import type { Account } from '../../../api/accounts/accounts'
import { FIGURE_SX } from '../../../components/display/figureSx'
import { formatMoney } from '../../../i18n/format'
import { useLocale } from '../../../providers/locale/useLocale'
import { netSettlementDirection } from '../lib/tradeMath'
import type { FormState } from '../lib/transferFormState'
import { tradeNetPreview } from '../lib/transferValidation'

interface TradeSettlementStripProps {
  form: FormState
  /** Every account, to name the cash side. */
  accounts: Account[]
}

/** The read-only net settlement the backend will derive on save: what the cash account pays or gets. */
export function TradeSettlementStrip({ form, accounts }: TradeSettlementStripProps) {
  const { t } = useTranslation(['transfers'])
  const { locale } = useLocale()

  const netPreview = tradeNetPreview(form)
  const direction = netSettlementDirection(netPreview)
  const account =
    accounts.find((a) => a.id === form.cashAccountId)?.name ??
    t('transfers:form.cashAccountFallback')

  return (
    <Stack
      direction="row"
      aria-live="polite"
      sx={{
        flexShrink: 0,
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        columnGap: 2,
        px: { xs: 2, sm: 3 },
        py: 1.25,
        bgcolor: 'brandSoft',
      }}
    >
      {netPreview === null || netPreview === 0 ? (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {netPreview === null
            ? t('transfers:form.previewEnterValues')
            : t('transfers:form.previewZero')}
        </Typography>
      ) : (
        <>
          <Typography variant="body2">
            {direction === 'cost'
              ? t('transfers:form.previewPay', { account })
              : t('transfers:form.previewReceive', { account })}
          </Typography>
          <Typography sx={{ ...FIGURE_SX, color: 'primary.main' }}>
            {formatMoney(Math.abs(netPreview), locale)}
          </Typography>
        </>
      )}
    </Stack>
  )
}
