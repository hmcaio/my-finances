import { useMemo, type SyntheticEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link as RouterLink, useSearchParams } from 'react-router-dom'
import {
  Box,
  Button,
  Link as MuiLink,
  Stack,
  Tab,
  Table,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  Typography,
} from '@mui/material'
import { useAccounts } from '../../../api/accounts/accountsQueries'
import { DataTableBody } from '../../../components/table/DataTableBody'
import { useQueryState } from '../../../hooks/queryState'
import { useLocale } from '../../../providers/locale/useLocale'
import { formatMoney } from '../../../i18n/format'
import { InvestmentAllocationCard } from './components/InvestmentAllocationCard'
import { InvestmentProductsOverviewSection } from './components/InvestmentProductsOverviewSection'
import { InvestmentTotalTile } from './components/InvestmentTotalTile'
import { InvestmentValueChart } from './components/InvestmentValueChart'
import {
  parseInvestmentsTab,
  serializeInvestmentsTab,
  type InvestmentsTab,
} from './lib/investmentsSearchParams'
import { PageContainer } from '../../../components/layout/PageContainer'
import { PageHeader } from '../../../components/layout/PageHeader'
import { NEUTRAL_BUTTON } from '../../../components/display/cardSx'
import { TitledCard } from '../../../components/display/TitledCard'

/**
 * The Investments page (F009, F023, redesigned by F046): the total value tile and one allocation
 * donut beside the value-over-time chart, above two sub-tabs - "Accounts" (the investment accounts
 * and their value) and "Products" (the filtered, paginated product list).
 *
 * Responsive (F021): one column below `lg`. The accounts table has only two data columns, so it
 * stays a plain table rather than becoming a `ResponsiveTable`.
 */
export function InvestmentsPage() {
  const { t } = useTranslation('investments')
  const { locale } = useLocale()
  const [searchParams, setSearchParams] = useSearchParams()
  const tab = parseInvestmentsTab(searchParams)
  const accountsQuery = useAccounts()
  const accounts = accountsQuery.data
  const accountsState = useQueryState(accountsQuery)
  const investmentAccounts = useMemo(
    () => (accounts ?? []).filter((a) => a.type === 'INVESTMENT'),
    [accounts],
  )

  function handleTabChange(_: SyntheticEvent, value: InvestmentsTab) {
    // replace: a tab click is a view change, not a page to go back to (same as the Ledger's filters)
    setSearchParams(serializeInvestmentsTab(value), { replace: true, preventScrollReset: true })
  }

  return (
    <PageContainer>
      <PageHeader title={t('title')} info={t('description')}>
        <Button component={RouterLink} to="/investments/snapshots" {...NEUTRAL_BUTTON}>
          {t('recordSnapshots')}
        </Button>
      </PageHeader>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: {
            xs: 'minmax(0, 1fr)',
            lg: 'minmax(0, 1fr) minmax(0, 2fr)',
          },
          gap: 2,
          mb: 2,
        }}
      >
        <Stack sx={{ gap: 2, minWidth: 0 }}>
          <InvestmentTotalTile />
          <InvestmentAllocationCard />
        </Stack>
        <InvestmentValueChart />
      </Box>

      <Tabs value={tab} onChange={handleTabChange} aria-label={t('tabsAria')}>
        <Tab
          value="accounts"
          label={t('accountsTab')}
          id="investments-tab-accounts"
          aria-controls="investments-tabpanel-accounts"
        />
        <Tab
          value="products"
          label={t('productsTab')}
          id="investments-tab-products"
          aria-controls="investments-tabpanel-products"
        />
      </Tabs>

      <Box
        role="tabpanel"
        id="investments-tabpanel-accounts"
        aria-labelledby="investments-tab-accounts"
        hidden={tab !== 'accounts'}
        sx={{ mt: 2 }}
      >
        {tab === 'accounts' && (
          <TitledCard title={t('investmentAccountsTitle')}>
            <TableContainer>
              <Table size="small" aria-label={t('investmentAccountsTitle')}>
                <TableHead>
                  <TableRow>
                    <TableCell>{t('accountColumn')}</TableCell>
                    <TableCell align="right">{t('valueColumn')}</TableCell>
                  </TableRow>
                </TableHead>
                <DataTableBody state={accountsState} onRetry={accountsState.reload} columns={2}>
                  {investmentAccounts.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={2} align="center">
                        <Typography sx={{ color: 'text.secondary' }}>
                          {t('emptyAccounts')}
                        </Typography>
                      </TableCell>
                    </TableRow>
                  )}
                  {investmentAccounts.map((account) => (
                    <TableRow key={account.id}>
                      <TableCell>
                        <MuiLink
                          component={RouterLink}
                          to={`/accounts/${account.id}`}
                          underline="hover"
                        >
                          {account.name}
                        </MuiLink>
                      </TableCell>
                      <TableCell align="right">{formatMoney(account.balance, locale)}</TableCell>
                    </TableRow>
                  ))}
                </DataTableBody>
              </Table>
            </TableContainer>
          </TitledCard>
        )}
      </Box>

      <Box
        role="tabpanel"
        id="investments-tabpanel-products"
        aria-labelledby="investments-tab-products"
        hidden={tab !== 'products'}
        sx={{ mt: 2 }}
      >
        {tab === 'products' && <InvestmentProductsOverviewSection />}
      </Box>
    </PageContainer>
  )
}
