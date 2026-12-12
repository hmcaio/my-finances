import { useMemo, useState, type SyntheticEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, Button, MenuItem, Select, Stack, Tab, Tabs } from '@mui/material'
import { useInvestmentCategories } from '../../../api/investments/taxonomy/investmentCategoriesQueries'
import { useFiiPortfolio } from '../../../api/investments/fii/fiiPortfolioQueries'
import { useInvestmentProducts } from '../../../api/investments/products/investmentProductsQueries'
import type { InvestmentProductStatus } from '../../../api/investments/products/investmentProducts'
import { useQueryState } from '../../../hooks/queryState'
import { MonthNavigator } from '../../../components/inputs/MonthNavigator'
import { ResponsiveTable, type ResponsiveColumn } from '../../../components/table/ResponsiveTable'
import { useLocale } from '../../../providers/locale/useLocale'
import { formatMoney, formatNumber } from '../../../i18n/format'
import { sortByName } from '../../../utils/sortByName'
import { currentMonth, monthRange } from '../../../utils/localDate'
import { AllocationPlanEditor } from './AllocationPlanEditor'
import { DividendHistorySection } from './DividendHistorySection'
import { FiiAllocationComparison } from './FiiAllocationComparison'
import { RegisterDividendDialog } from './RegisterDividendDialog'
import type { FiiPortfolioRow } from '../../../api/investments/fii/fiiPortfolio'
import { PageContainer } from '../../../components/layout/PageContainer'
import { PageHeader } from '../../../components/layout/PageHeader'
import { PageSection } from '../../../components/layout/PageSection'
import { NEUTRAL_BUTTON } from '../../../components/display/cardSx'
import { SnapshotChip } from '../../../components/display/SnapshotChip'
import { StatTile } from '../../../components/display/StatTile'
import { useDividendTotalsByMonth } from '../../../api/investments/fii/fiiDividendsQueries'

/** The sub-category name every FII product is classified under (mirrors `AllocationPlanService`). */
const FII_SUBCATEGORY_NAME = 'REITs (FIIs)'

type FiiTab = 'holdings' | 'dividends' | 'allocationPlan'

const TABS: FiiTab[] = ['holdings', 'dividends', 'allocationPlan']

/**
 * The FII portfolio page (F026, ADR 0023, redesigned by F046): totals tiles, the actual-vs-planned
 * bars, then one card with three tabs - Holdings (one row per FII, closed ones hidden by default),
 * Dividends and Allocation plan. The header's month drives the tiles, the bars and the holdings;
 * the dividend history keeps its own period. The totals cover the rows the status filter lists, and
 * every figure is the backend's (ADR 0038).
 */
export function FiiPage() {
  const { t } = useTranslation('fii')
  const { locale } = useLocale()
  const categoriesQuery = useInvestmentCategories()
  const categories = categoriesQuery.data
  const productsQuery = useInvestmentProducts()
  const products = productsQuery.data

  const fiiSubcategoryId = useMemo(
    () =>
      (categories ?? [])
        .flatMap((c) => c.subcategories)
        .find((s) => s.name === FII_SUBCATEGORY_NAME)?.id,
    [categories],
  )
  // The pickers label these by ticker, so that is the order they list them in.
  const fiiProducts = useMemo(
    () =>
      sortByName(
        (products ?? []).filter((p) => p.investmentSubcategoryId === fiiSubcategoryId),
        (p) => p.ticker ?? p.name,
        locale,
      ),
    [products, fiiSubcategoryId, locale],
  )

  const [status, setStatus] = useState<InvestmentProductStatus>('OPEN')
  const [month, setMonth] = useState(currentMonth())
  const portfolioQuery = useFiiPortfolio(status, month)
  const portfolio = portfolioQuery.data?.rows
  // While another month loads, the previous one's figures must not stand in for it.
  const totals = portfolioQuery.isPlaceholderData ? undefined : portfolioQuery.data?.totals
  const portfolioState = useQueryState(portfolioQuery)
  const dividendsQuery = useDividendTotalsByMonth(monthRange(month))
  const dividends = dividendsQuery.isPlaceholderData ? undefined : dividendsQuery.data

  const [registerOpen, setRegisterOpen] = useState(false)
  const [tab, setTab] = useState<FiiTab>('holdings')

  function handleTabChange(_: SyntheticEvent, value: FiiTab) {
    setTab(value)
  }

  const money = (value: number | undefined) =>
    value === undefined ? '—' : formatMoney(value, locale)

  const columns: ResponsiveColumn<FiiPortfolioRow>[] = [
    { key: 'ticker', header: t('columns.ticker'), render: (r) => r.ticker ?? '-', role: 'primary' },
    {
      key: 'name',
      header: t('columns.name'),
      render: (r) => r.name,
      role: 'secondary',
      tabletPriority: 'low',
    },
    {
      key: 'cotas',
      header: t('columns.cotas'),
      render: (r) => formatNumber(r.cotasHeld, locale, 0),
      align: 'right',
    },
    {
      key: 'contributed',
      header: t('columns.contributed'),
      render: (r) => formatMoney(r.amountContributed, locale),
      align: 'right',
      tabletPriority: 'low',
    },
    {
      key: 'value',
      header: t('columns.value'),
      render: (r) => formatMoney(r.currentValue, locale),
      align: 'right',
    },
    {
      key: 'snapshot',
      header: t('columns.snapshot'),
      render: (r) => <SnapshotChip date={r.latestSnapshotDate} needsSnapshot={r.needsSnapshot} />,
    },
  ]

  return (
    <PageContainer>
      <PageHeader title={t('title')} info={t('description')}>
        <Stack
          direction="row"
          sx={{ flexWrap: 'wrap', gap: 2, alignItems: 'center', justifyContent: 'flex-end' }}
        >
          <MonthNavigator
            label={t('monthLabel')}
            previousLabel={t('previousMonth')}
            nextLabel={t('nextMonth')}
            value={month}
            onChange={setMonth}
            clampToCurrentMonth
          />
          <Button {...NEUTRAL_BUTTON} onClick={() => setRegisterOpen(true)}>
            {t('registerDividendButton')}
          </Button>
        </Stack>
      </PageHeader>

      <Box
        component="section"
        aria-label={t('tiles.aria')}
        sx={{
          display: 'grid',
          gap: { xs: 1.5, sm: 2 },
          gridTemplateColumns: {
            xs: 'repeat(2, minmax(0, 1fr))',
            md: 'repeat(4, minmax(0, 1fr))',
          },
          mb: 2,
        }}
      >
        <StatTile label={t('tiles.currentValue')} value={money(totals?.currentValue)} />
        <StatTile label={t('tiles.contributed')} value={money(totals?.contributed)} />
        <StatTile
          label={t('tiles.cotas')}
          value={totals ? formatNumber(totals.cotasHeld, locale, 0) : '—'}
        />
        <StatTile
          label={t('tiles.dividends')}
          // The endpoint lists only the months that have dividends.
          value={money(dividends && (dividends.find((d) => d.month === month)?.amount ?? 0))}
          valueColor="primary.main"
        />
      </Box>

      <FiiAllocationComparison month={month} />

      <PageSection sx={{ mt: 2 }}>
        <Tabs
          value={tab}
          onChange={handleTabChange}
          aria-label={t('tabs.aria')}
          variant="scrollable"
          allowScrollButtonsMobile
          sx={{
            borderBottom: 1,
            borderColor: 'divider',
            mb: 2,
            // Narrow padding on a phone, so the three tabs fit inside the card at 360px.
            '& .MuiTab-root': { px: { xs: 0.75, sm: 2 }, minWidth: { xs: 0, sm: 90 } },
          }}
        >
          {TABS.map((value) => (
            <Tab
              key={value}
              value={value}
              label={t(`tabs.${value}`)}
              id={`fii-tab-${value}`}
              aria-controls={`fii-tabpanel-${value}`}
            />
          ))}
        </Tabs>

        {TABS.map((value) => (
          <Box
            key={value}
            role="tabpanel"
            id={`fii-tabpanel-${value}`}
            aria-labelledby={`fii-tab-${value}`}
            hidden={tab !== value}
          >
            {tab === value && value === 'holdings' && (
              <>
                <Stack direction="row" sx={{ justifyContent: 'flex-end', mb: 1 }}>
                  <Select
                    size="small"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as InvestmentProductStatus)}
                    aria-label={t('statusAria')}
                  >
                    <MenuItem value="OPEN">{t('statusOpen')}</MenuItem>
                    <MenuItem value="CLOSED">{t('statusClosed')}</MenuItem>
                    <MenuItem value="ALL">{t('statusAll')}</MenuItem>
                  </Select>
                </Stack>
                <ResponsiveTable
                  embedded
                  columns={columns}
                  rows={portfolio}
                  getRowKey={(r) => r.productId}
                  state={portfolioState}
                  emptyMessage={t('emptyPortfolio')}
                  aria-label={t('portfolioAria')}
                />
              </>
            )}
            {tab === value && value === 'dividends' && (
              <DividendHistorySection fiiProducts={fiiProducts} />
            )}
            {tab === value && value === 'allocationPlan' && (
              <AllocationPlanEditor fiiProducts={fiiProducts} />
            )}
          </Box>
        ))}
      </PageSection>

      <RegisterDividendDialog
        open={registerOpen}
        onClose={() => setRegisterOpen(false)}
        fiiProducts={fiiProducts}
      />
    </PageContainer>
  )
}
