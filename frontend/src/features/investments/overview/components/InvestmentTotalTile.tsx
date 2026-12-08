import { useTranslation } from 'react-i18next'
import { useInvestmentValueTotalSeries } from '../../../../api/investments/products/investmentValueSeriesQueries'
import { StatTile } from '../../../../components/display/StatTile'
import { formatMoney } from '../../../../i18n/format'
import { useLocale } from '../../../../providers/locale/useLocale'

/**
 * The total value of every holding and the net cash put in, both from the latest month of the total
 * series (F046). Side by side, nothing subtracted: returns are a non-goal (PRD §3). A figure not
 * loaded, or a value no snapshot gives yet, reads as a dash; the chart beside it reports a failure.
 */
export function InvestmentTotalTile() {
  const { t } = useTranslation('investments')
  const { locale } = useLocale()
  const latest = useInvestmentValueTotalSeries().data?.at(-1)
  return (
    <StatTile
      hero
      label={t('total.label')}
      value={latest && latest.value !== null ? formatMoney(latest.value, locale) : '—'}
      note={
        latest && t('total.contributed', { amount: formatMoney(latest.contributedToDate, locale) })
      }
    />
  )
}
