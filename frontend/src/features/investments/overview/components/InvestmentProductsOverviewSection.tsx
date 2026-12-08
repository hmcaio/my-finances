import { useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { Link as RouterLink } from 'react-router-dom'
import {
  Chip,
  Link as MuiLink,
  MenuItem,
  Paper,
  Select,
  Stack,
  TextField,
  Typography,
  type Theme,
} from '@mui/material'
import { useAccounts } from '../../../../api/accounts/accountsQueries'
import { useInvestmentCategories } from '../../../../api/investments/taxonomy/investmentCategoriesQueries'
import type {
  InvestmentProduct,
  InvestmentProductFilter,
} from '../../../../api/investments/products/investmentProducts'
import { useInvestmentProductsPage } from '../../../../api/investments/products/investmentProductsQueries'
import type { SnapshotSheetRow } from '../../../../api/investments/products/investmentSnapshotSheet'
import { useSnapshotSheet } from '../../../../api/investments/products/investmentSnapshotSheetQueries'
import { ErrorAlert } from '../../../../components/feedback/ErrorAlert'
import { ResponsiveFilterBar } from '../../../../components/layout/ResponsiveFilterBar'
import { PaginationControls } from '../../../../components/table/PaginationControls'
import {
  ResponsiveTable,
  type ResponsiveColumn,
} from '../../../../components/table/ResponsiveTable'
import { combineLoadState, useQueryState } from '../../../../hooks/queryState'
import { formatDate, formatMoney } from '../../../../i18n/format'
import { translateSeedName } from '../../../../i18n/seedNames'
import { useLocale } from '../../../../providers/locale/useLocale'
import { nameLookup } from '../../../../utils/nameLookup'
import { WRAP_ANYWHERE } from '../../../../components/layout/layoutSx'
import { SELECT_MIN_WIDTH } from '../../../../components/layout/layoutSx'
import { TitledCard } from '../../../../components/display/TitledCard'
import type { Tone } from '../../../../theme'

const PAGE_SIZE = 20

/** A plain `YYYY-MM-DD` date: formatted in UTC so no local time zone shifts it a day. */
const DATE_OPTIONS: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeZone: 'UTC' }

/** A row's own derived status (the response's `closed` field, F023). */
function statusChip(product: InvestmentProduct, t: TFunction<'investments'>) {
  return (
    <Chip
      label={product.closed ? t('productsList.statusClosed') : t('productsList.statusOpen')}
      size="small"
      sx={toneSx(product.closed ? 'grey' : 'teal')}
    />
  )
}

function toneSx(tone: Tone) {
  return (theme: Theme) => ({
    fontWeight: 600,
    // Optional: a component rendered outside the app's ThemeProvider (tests) has no tones.
    bgcolor: theme.palette.tones?.[tone].background,
    color: theme.palette.tones?.[tone].text,
  })
}

/** One line per open holding, at one height so the account, value and date columns line up. */
const LINE_SX = { minHeight: 28, justifyContent: 'center' } as const

/**
 * The global, filtered, paginated product list (F023 spec): server-paginated across every
 * account, filterable by category, sub-category, account (has a holding there) and status
 * (derived Open/Closed/All, default Open). Read-only - a row links to the product detail page
 * (F022) for management (create/edit/close/add-holding stay there, so that flow isn't duplicated).
 * Each row also lists every open holding's account, latest value and snapshot date, never summed,
 * taken from the snapshot sheet read (F040), which covers all products at once; a date chip says
 * "Needs snapshot" when the backend flags the holding (F046). The status column shows only under
 * the "All" filter, where it differs between rows. Drawn as a card with the filters on its title
 * row (F046).
 * Mirrors `TransactionsPage`'s filter/table/pagination structure.
 */
export function InvestmentProductsOverviewSection() {
  const { t } = useTranslation('investments')
  const { locale } = useLocale()
  const [page, setPage] = useState(0)
  const [filters, setFilters] = useState<InvestmentProductFilter>({ status: 'OPEN' })
  const [error, setError] = useState<string | null>(null)

  const categoriesQuery = useInvestmentCategories()
  const categories = categoriesQuery.data
  const categoriesState = useQueryState(categoriesQuery, setError)
  const accountsQuery = useAccounts(true)
  const accounts = accountsQuery.data
  const accountsState = useQueryState(accountsQuery, setError)
  const investmentAccounts = useMemo(
    () => (accounts ?? []).filter((a) => a.type === 'INVESTMENT'),
    [accounts],
  )
  const productsQuery = useInvestmentProductsPage(filters, page, PAGE_SIZE)
  const products = productsQuery.data?.content
  const pageInfo = productsQuery.data
    ? {
        number: productsQuery.data.page.number,
        totalPages: productsQuery.data.page.totalPages,
      }
    : null
  const productsState = useQueryState(productsQuery, setError)
  const sheetQuery = useSnapshotSheet()
  const sheet = sheetQuery.data
  const sheetState = useQueryState(sheetQuery, setError)

  function updateFilter(patch: Partial<InvestmentProductFilter>) {
    setFilters((prev) => ({ ...prev, ...patch }))
    setPage(0)
  }

  function clearFilters() {
    setFilters({ status: 'OPEN' })
    setPage(0)
  }

  const activeFilterCount = [
    filters.categoryId,
    filters.subcategoryId,
    filters.accountId,
    filters.name,
  ].filter(Boolean).length

  const categoryName = useMemo(
    () => nameLookup(categories ?? [], (c) => translateSeedName('investmentCategories', c.name, t)),
    [categories, t],
  )
  const subcategoryName = useMemo(
    () =>
      nameLookup(
        (categories ?? []).flatMap((c) => c.subcategories),
        (s) => translateSeedName('investmentSubcategories', s.name, t),
      ),
    [categories, t],
  )
  const subcategoryOptions = useMemo(
    () => (categories ?? []).find((c) => c.id === filters.categoryId)?.subcategories ?? [],
    [categories, filters.categoryId],
  )

  const openHoldingsByProduct = useMemo(() => {
    const byProduct = new Map<string, SnapshotSheetRow[]>()
    for (const row of sheet ?? []) {
      byProduct.set(row.productId, [...(byProduct.get(row.productId) ?? []), row])
    }
    return byProduct
  }, [sheet])

  // The sheet is part of the load state: a row without it would claim to have no open holding.
  const tableState = combineLoadState(categoriesState, accountsState, productsState, sheetState)
  function retry() {
    setError(null)
    tableState.reload()
  }

  function productLink(product: InvestmentProduct) {
    return (
      <MuiLink component={RouterLink} to={`/investment-products/${product.id}`} underline="hover">
        {product.name}
      </MuiLink>
    )
  }

  /** One cell per open holding, or a dash for a product with none. */
  function perHolding(product: InvestmentProduct, render: (row: SnapshotSheetRow) => ReactNode) {
    const holdings = openHoldingsByProduct.get(product.id)
    if (!holdings) return '—'
    return holdings.map((row) => (
      <Stack key={row.holdingId} sx={LINE_SX}>
        {render(row)}
      </Stack>
    ))
  }

  function latestValue({ latestSnapshot }: SnapshotSheetRow) {
    return latestSnapshot ? formatMoney(latestSnapshot.balance, locale) : '—'
  }

  function freshnessChip({ latestSnapshot, needsSnapshot }: SnapshotSheetRow) {
    const date = latestSnapshot && formatDate(latestSnapshot.date, locale, DATE_OPTIONS)
    const label = needsSnapshot
      ? date
        ? t('productsList.needsSnapshotSince', { date })
        : t('productsList.needsSnapshot')
      : (date ?? t('productsList.noSnapshot'))
    return (
      <Chip
        label={label}
        size="small"
        sx={[
          toneSx(needsSnapshot ? 'gold' : latestSnapshot ? 'teal' : 'grey'),
          { alignSelf: 'flex-start', maxWidth: '100%' },
        ]}
      />
    )
  }

  function classification(product: InvestmentProduct) {
    const category = categoryName(product.investmentCategoryId)
    return product.investmentSubcategoryId
      ? `${category} · ${subcategoryName(product.investmentSubcategoryId)}`
      : category
  }

  const columns: ResponsiveColumn<InvestmentProduct>[] = [
    { key: 'name', header: t('productsList.columns.name'), render: productLink, role: 'primary' },
    {
      key: 'category',
      header: t('productsList.columns.category'),
      tabletPriority: 'low',
      render: classification,
    },
    {
      key: 'account',
      header: t('productsList.columns.account'),
      render: (p) => perHolding(p, (row) => row.accountName),
    },
    {
      key: 'value',
      header: t('productsList.columns.value'),
      align: 'right',
      render: (p) => perHolding(p, latestValue),
    },
    {
      key: 'latestSnapshot',
      header: t('productsList.columns.latestSnapshot'),
      render: (p) => perHolding(p, freshnessChip),
    },
    ...(filters.status === 'ALL'
      ? [
          {
            key: 'status',
            header: t('productsList.columns.status'),
            render: (p: InvestmentProduct) => statusChip(p, t),
          },
        ]
      : []),
  ]

  const filterBar = (
    <ResponsiveFilterBar activeCount={activeFilterCount} onClear={clearFilters} sx={{ mb: 0 }}>
      <Select
        size="small"
        displayEmpty
        value={filters.categoryId ?? ''}
        onChange={(e) =>
          updateFilter({ categoryId: e.target.value || undefined, subcategoryId: undefined })
        }
        aria-label={t('productsList.categoryFilterAria')}
        sx={SELECT_MIN_WIDTH}
      >
        <MenuItem value="">{t('productsList.allCategories')}</MenuItem>
        {categories?.map((c) => (
          <MenuItem key={c.id} value={c.id}>
            {translateSeedName('investmentCategories', c.name, t)}
          </MenuItem>
        ))}
      </Select>
      <Select
        size="small"
        displayEmpty
        value={filters.subcategoryId ?? ''}
        onChange={(e) => updateFilter({ subcategoryId: e.target.value || undefined })}
        disabled={!filters.categoryId}
        aria-label={t('productsList.subcategoryFilterAria')}
        sx={SELECT_MIN_WIDTH}
      >
        <MenuItem value="">{t('productsList.allSubcategories')}</MenuItem>
        {subcategoryOptions.map((s) => (
          <MenuItem key={s.id} value={s.id}>
            {translateSeedName('investmentSubcategories', s.name, t)}
          </MenuItem>
        ))}
      </Select>
      <Select
        size="small"
        displayEmpty
        value={filters.accountId ?? ''}
        onChange={(e) => updateFilter({ accountId: e.target.value || undefined })}
        aria-label={t('productsList.accountFilterAria')}
        sx={SELECT_MIN_WIDTH}
      >
        <MenuItem value="">{t('productsList.allAccounts')}</MenuItem>
        {investmentAccounts.map((a) => (
          <MenuItem key={a.id} value={a.id}>
            {a.name}
          </MenuItem>
        ))}
      </Select>
      <TextField
        label={t('productsList.columns.name')}
        size="small"
        value={filters.name ?? ''}
        onChange={(e) => updateFilter({ name: e.target.value || undefined })}
      />
      <Select
        size="small"
        value={filters.status ?? 'OPEN'}
        onChange={(e) =>
          updateFilter({ status: e.target.value as InvestmentProductFilter['status'] })
        }
        aria-label={t('productsList.statusFilterAria')}
        sx={SELECT_MIN_WIDTH}
      >
        <MenuItem value="OPEN">{t('productsList.statusOpen')}</MenuItem>
        <MenuItem value="CLOSED">{t('productsList.statusClosed')}</MenuItem>
        <MenuItem value="ALL">{t('productsList.statusAll')}</MenuItem>
      </Select>
    </ResponsiveFilterBar>
  )

  return (
    <TitledCard title={t('productsTitle')} action={filterBar}>
      <ErrorAlert message={error} onDismiss={() => setError(null)} />

      <ResponsiveTable
        embedded
        aria-label={t('productsList.aria')}
        columns={columns}
        rows={products}
        getRowKey={(p) => p.id}
        state={tableState}
        onRetry={retry}
        emptyMessage={t('productsList.emptyList')}
        renderCard={(product) => (
          <Paper variant="outlined" sx={{ p: 1.5 }}>
            <Stack
              direction="row"
              sx={{ justifyContent: 'space-between', gap: 2, flexWrap: 'wrap' }}
            >
              <Typography variant="subtitle1" component="div" sx={WRAP_ANYWHERE}>
                {productLink(product)}
              </Typography>
              {filters.status === 'ALL' && statusChip(product, t)}
            </Stack>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {classification(product)}
            </Typography>
            <Stack sx={{ mt: 1, gap: 1 }}>
              {openHoldingsByProduct.get(product.id)?.map((row) => (
                <Stack key={row.holdingId} sx={{ gap: 0.5 }}>
                  <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 2 }}>
                    <Typography variant="body2" sx={WRAP_ANYWHERE}>
                      {row.accountName}
                    </Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {latestValue(row)}
                    </Typography>
                  </Stack>
                  {freshnessChip(row)}
                </Stack>
              ))}
            </Stack>
          </Paper>
        )}
      />

      <PaginationControls pageInfo={pageInfo} onPageChange={setPage} sx={{ mt: 1, mb: 0 }} />
    </TitledCard>
  )
}
