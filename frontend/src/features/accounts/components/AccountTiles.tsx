import { useTranslation } from 'react-i18next'
import { Box } from '@mui/material'
import type { Account } from '../../../api/accounts/accounts'
import { useSnapshotSheet } from '../../../api/investments/products/investmentSnapshotSheetQueries'
import { StatTile } from '../../../components/display/StatTile'
import { formatDate, formatMoney } from '../../../i18n/format'
import { useLocale } from '../../../providers/locale/useLocale'

/**
 * An account's headline figures (F049): what it holds today (owed on a credit card, invested on an
 * INVESTMENT account), what it opened with, and when it closed.
 */
export function AccountTiles({ account }: { account: Account }) {
  const { t } = useTranslation('accounts')
  const { locale } = useLocale()
  const investment = account.type === 'INVESTMENT'
  const label =
    account.type === 'CREDIT_CARD'
      ? t('detail.owed')
      : investment
        ? t('detail.invested')
        : t('detail.balance')

  return (
    <Box
      sx={{
        display: 'grid',
        gap: 2,
        mb: 3,
        gridTemplateColumns: {
          xs: 'repeat(auto-fit, minmax(140px, 1fr))',
          sm: 'repeat(auto-fit, minmax(220px, 1fr))',
        },
      }}
    >
      <StatTile
        hero
        label={label}
        value={formatMoney(account.balance, locale)}
        note={investment ? <HoldingsNote accountId={account.id} /> : t('detail.today')}
      />
      {account.openingBalance !== null && account.openingBalanceDate !== null && (
        <StatTile
          label={t('detail.openingBalance')}
          value={formatMoney(account.openingBalance, locale)}
          note={t('detail.onDate', { date: formatDate(account.openingBalanceDate, locale) })}
        />
      )}
      {account.closedDate && (
        <StatTile label={t('detail.closedOn')} value={formatDate(account.closedDate, locale)} />
      )}
    </Box>
  )
}

/** How many holdings are open and how fresh the newest is: a count and a maximum of loaded rows. */
function HoldingsNote({ accountId }: { accountId: string }) {
  const { t } = useTranslation('accounts')
  const { locale } = useLocale()
  const rows = useSnapshotSheet().data?.filter((row) => row.accountId === accountId)
  if (!rows) return null
  const holdings = t('detail.openHoldings', { count: rows.length })
  // ISO dates sort as text.
  const latest = rows
    .flatMap((row) => (row.latestSnapshot ? [row.latestSnapshot.date] : []))
    .sort()
    .at(-1)
  return latest
    ? t('detail.latestSnapshot', { holdings, date: formatDate(latest, locale) })
    : holdings
}
