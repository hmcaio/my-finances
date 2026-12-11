import { useTranslation } from 'react-i18next'
import { Button, Chip, Stack, Tooltip, Typography } from '@mui/material'
import type { InvestmentHolding } from '../../../../api/investments/products/investmentHoldings'
import { useLocale } from '../../../../providers/locale/useLocale'
import { formatDate, formatMoney } from '../../../../i18n/format'
import { PageSection } from '../../../../components/layout/PageSection'

interface CurrentValueCardProps {
  holding: InvestmentHolding
  /** Name of the holding's account, shown beside the heading; omitted while accounts load. */
  accountName: string | undefined
  canTrade: boolean
  onTrade: (direction: 'buy' | 'sell') => void
}

/** The selected holding's status, latest snapshot value and the Buy/Sell entry points. */
export function CurrentValueCard({
  holding,
  accountName,
  canTrade,
  onTrade,
}: CurrentValueCardProps) {
  const { t } = useTranslation('investmentProducts')
  const { locale } = useLocale()
  return (
    <PageSection>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
        <Typography variant="overline" sx={{ color: 'text.secondary' }}>
          {t('detail.currentValue')} {accountName ? `(${accountName})` : ''}
        </Typography>
        {holding.closed ? (
          <Chip label={t('detail.statusClosed')} size="small" />
        ) : (
          <Chip label={t('detail.statusOpen')} size="small" color="success" />
        )}
        {holding.needsSnapshot && (
          <Tooltip title={t('detail.needsSnapshotTooltip')}>
            <Chip label={t('detail.needsSnapshotChip')} size="small" color="warning" />
          </Tooltip>
        )}
      </Stack>
      <Typography variant="h3" component="p" sx={{ mb: 1, mt: 1 }}>
        {holding.latestSnapshot ? formatMoney(holding.latestSnapshot.balance, locale) : '-'}
      </Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>
        {holding.latestSnapshot
          ? t('detail.latestSnapshotLine', {
              date: formatDate(holding.latestSnapshot.date, locale),
            })
          : t('detail.noSnapshotYet')}
      </Typography>
      <Stack direction="row" sx={{ gap: 2 }}>
        <Button variant="contained" disabled={!canTrade} onClick={() => onTrade('buy')}>
          {t('detail.buyButton')}
        </Button>
        <Button variant="outlined" disabled={!canTrade} onClick={() => onTrade('sell')}>
          {t('detail.sellButton')}
        </Button>
      </Stack>
    </PageSection>
  )
}
