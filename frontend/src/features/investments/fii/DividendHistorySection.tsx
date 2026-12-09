import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Box,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material'
import {
  useDividendTotalsByMonth,
  useDividendTotalsByTicker,
  useDividends,
} from '../../../api/investments/fii/fiiDividendsQueries'
import type { InvestmentProduct } from '../../../api/investments/products/investmentProducts'
import { MultiSelectFilter } from '../../../components/inputs/MultiSelectFilter'
import { PeriodControl } from '../../../components/inputs/PeriodControl'
import { CARD_TITLE_SX } from '../../../components/display/cardSx'
import { DataTableBody } from '../../../components/table/DataTableBody'
import { useQueryState } from '../../../hooks/queryState'
import { useLocale } from '../../../providers/locale/useLocale'
import { formatDate, formatMoney, formatMonth } from '../../../i18n/format'
import { currentMonthPeriod, periodBounds } from '../../../utils/period'

/** A plain `YYYY-MM-DD` date: formatted in UTC so no local time zone shifts it a day. */
const DATE_OPTIONS: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeZone: 'UTC' }

interface DividendHistorySectionProps {
  fiiProducts: InvestmentProduct[]
}

/**
 * Dividend history (F026 spec): the Ledger's month / range control, a multi-select ticker filter,
 * the matching dividend transactions, and totals grouped by ticker and by month. The totals follow
 * the period only, never the ticker filter.
 */
export function DividendHistorySection({ fiiProducts }: DividendHistorySectionProps) {
  const { t } = useTranslation('fii')
  const { locale } = useLocale()
  const [period, setPeriod] = useState(currentMonthPeriod)
  const [productIds, setProductIds] = useState<string[]>([])

  const bounds = periodBounds(period)
  const dividendsQuery = useDividends({ ...bounds, productId: productIds })
  const dividends = dividendsQuery.data
  const dividendsState = useQueryState(dividendsQuery)
  const totalsByTickerQuery = useDividendTotalsByTicker(bounds)
  const totalsByTicker = totalsByTickerQuery.data ?? []
  const totalsByMonthQuery = useDividendTotalsByMonth(bounds)
  const totalsByMonth = totalsByMonthQuery.data ?? []

  function retry() {
    dividendsState.reload()
  }

  return (
    <Box>
      <Typography component="h2" sx={{ ...CARD_TITLE_SX, mb: 1 }}>
        {t('dividendHistory.title')}
      </Typography>

      <PeriodControl
        value={period}
        onChange={(patch) => setPeriod((previous) => ({ ...previous, ...patch }))}
        monthLabel={t('dividendHistory.monthLabel')}
        previousMonthLabel={t('dividendHistory.previousMonth')}
        nextMonthLabel={t('dividendHistory.nextMonth')}
      />
      <Stack direction="row" sx={{ mb: 2 }}>
        <MultiSelectFilter
          options={fiiProducts.map((p) => ({ value: p.id, label: p.ticker ?? p.name }))}
          value={productIds}
          onChange={setProductIds}
          aria-label={t('dividendHistory.tickerAria')}
          allLabel={t('dividendHistory.allTickers')}
          countLabel={(count) => t('dividendHistory.tickersSelected', { count })}
        />
      </Stack>

      <TableContainer sx={{ mb: 3 }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>{t('dividendHistory.columns.date')}</TableCell>
              <TableCell>{t('dividendHistory.columns.ticker')}</TableCell>
              <TableCell align="right">{t('dividendHistory.columns.amount')}</TableCell>
            </TableRow>
          </TableHead>
          <DataTableBody state={dividendsState} onRetry={retry} columns={3}>
            {dividends?.length === 0 && (
              <TableRow>
                <TableCell colSpan={3} align="center">
                  <Typography sx={{ color: 'text.secondary' }}>
                    {t('dividendHistory.emptyList')}
                  </Typography>
                </TableCell>
              </TableRow>
            )}
            {dividends?.map((dividend) => (
              <TableRow key={dividend.transactionId}>
                <TableCell>{formatDate(dividend.date, locale, DATE_OPTIONS)}</TableCell>
                <TableCell>{dividend.ticker ?? '-'}</TableCell>
                <TableCell align="right">{formatMoney(dividend.amount, locale)}</TableCell>
              </TableRow>
            ))}
          </DataTableBody>
        </Table>
      </TableContainer>

      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 4 }}>
        <Box>
          <Typography variant="subtitle2" sx={{ mb: 1 }}>
            {t('dividendHistory.totalsByTickerTitle')}
          </Typography>
          <Table size="small">
            <TableBody>
              {totalsByTicker.map((total) => (
                <TableRow key={total.productId ?? total.ticker ?? 'unknown'}>
                  <TableCell>{total.ticker ?? '-'}</TableCell>
                  <TableCell align="right">{formatMoney(total.amount, locale)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
        <Box>
          <Typography variant="subtitle2" sx={{ mb: 1 }}>
            {t('dividendHistory.totalsByMonthTitle')}
          </Typography>
          <Table size="small">
            <TableBody>
              {totalsByMonth.map((total) => (
                <TableRow key={total.month}>
                  <TableCell>{formatMonth(total.month, locale)}</TableCell>
                  <TableCell align="right">{formatMoney(total.amount, locale)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      </Stack>
    </Box>
  )
}
