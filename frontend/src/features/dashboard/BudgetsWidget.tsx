import { useTranslation } from 'react-i18next'
import { Typography } from '@mui/material'
import { useBudgetReport } from '../../api/budgets/budgetsQueries'
import { TitledCard } from '../../components/display/TitledCard'
import { formatMoney } from '../../i18n/format'
import { useLocale } from '../../providers/locale/useLocale'
import { currentMonth } from '../../utils/localDate'
import { BudgetVsActualReport } from '../budgets/BudgetVsActualReport'

/**
 * The dashboard's budgets card (F045): the current month's lines, headed by what is budgeted, both
 * from the budget report (ADR 0038).
 */
export function BudgetsWidget() {
  const { t } = useTranslation('dashboard')
  const { locale } = useLocale()
  const month = currentMonth()
  const report = useBudgetReport(month).data
  const capped = report?.lines.some((line) => line.cap !== null)

  return (
    <TitledCard
      title={t('sections.budgets')}
      action={
        report &&
        capped && (
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t('budgets.budgeted', { amount: formatMoney(report.totals.cap, locale) })}
          </Typography>
        )
      }
    >
      <BudgetVsActualReport month={month} embedded />
    </TitledCard>
  )
}
