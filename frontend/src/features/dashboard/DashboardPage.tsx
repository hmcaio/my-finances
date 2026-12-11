import { useTranslation } from 'react-i18next'
import { Box, Stack, Typography } from '@mui/material'
import { TitledCard } from '../../components/display/TitledCard'
import { PageContainer } from '../../components/layout/PageContainer'
import { PageHeader } from '../../components/layout/PageHeader'
import { formatMonthYear } from '../../i18n/format'
import { useLocale } from '../../providers/locale/useLocale'
import { currentMonth } from '../../utils/localDate'
import { InvestmentAllocationChart } from '../investments/overview/components/InvestmentAllocationChart'
import { NetWorthTrendChart } from '../netWorth/NetWorthTrendChart'
import { PendingOccurrencesWidget } from '../recurringTemplates/PendingOccurrencesWidget'
import { AccountBalancesWidget } from './AccountBalancesWidget'
import { BudgetsWidget } from './BudgetsWidget'
import { KeyFigureTiles } from './components/KeyFigureTiles'
import { GoalsWidget } from './GoalsWidget'
import { SpendByCategoryWidget } from './SpendByCategoryWidget'

/**
 * The dashboard (F012, redrawn by F045, PRD S6.8): the headline figures, then widgets other
 * features own - each fetches its own data, so there is no dashboard endpoint (see F012 spec).
 * Nothing here coordinates refreshes: any successful write refetches every widget through the
 * global query invalidation (F019).
 */
export function DashboardPage() {
  const { t } = useTranslation('dashboard')
  const { locale } = useLocale()
  const gap = { xs: 2, sm: 3 }
  return (
    <PageContainer>
      <PageHeader title={t('title')} sx={{ mb: 0.5 }} />
      <Typography variant="body2" sx={{ mb: gap, color: 'text.secondary' }}>
        {formatMonthYear(currentMonth(), locale)}
      </Typography>

      <Stack sx={{ gap }}>
        <KeyFigureTiles />

        {/* Three columns from `lg`: net worth beside the accounts, then spend, budgets and
            allocation. One column below; the cards of one row end level. */}
        <Box
          role="group"
          aria-label={t('sections.overview')}
          sx={{
            display: 'grid',
            gap: 2,
            gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'repeat(3, minmax(0, 1fr))' },
          }}
        >
          <NetWorthTrendChart sx={{ gridColumn: { lg: 'span 2' } }} />
          <AccountBalancesWidget />
          <SpendByCategoryWidget />
          <BudgetsWidget />
          <TitledCard title={t('sections.investmentAllocation')}>
            <InvestmentAllocationChart compact />
          </TitledCard>
        </Box>

        {/* Renders nothing, and so takes no gap, while no goal is flagged (F039). */}
        <GoalsWidget />
        <PendingOccurrencesWidget />
      </Stack>
    </PageContainer>
  )
}
