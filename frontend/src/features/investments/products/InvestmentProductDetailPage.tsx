import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams, useSearchParams } from 'react-router-dom'
import { Alert, Box, Skeleton, Tab, Tabs, Typography } from '@mui/material'
import { useAccounts } from '../../../api/accounts/accountsQueries'
import { defaultErrorMessage } from '../../../api/core/apiError'
import { useInvestmentCategories } from '../../../api/investments/taxonomy/investmentCategoriesQueries'
import { useInvestmentSegments } from '../../../api/investments/taxonomy/investmentSegmentsQueries'
import { useInvestmentHoldingsByProduct } from '../../../api/investments/products/investmentHoldingsQueries'
import { useInvestmentProduct } from '../../../api/investments/products/investmentProductsQueries'
import { useInvestmentSnapshots } from '../../../api/investments/products/investmentSnapshotsQueries'
import { useInvestmentValueSeries } from '../../../api/investments/products/investmentValueSeriesQueries'
import { useTradeConfirmationLinesByProduct } from '../../../api/investments/products/tradeConfirmationLinesQueries'
import { ErrorAlert } from '../../../components/feedback/ErrorAlert'
import { fadeInSx } from '../../../components/feedback/fadeIn'
import { combineLoadState, useQueryState } from '../../../hooks/queryState'
import { useDelayedFlag } from '../../../hooks/useDelayedFlag'
import { nameLookup } from '../../../utils/nameLookup'
import { HoldingDialogs } from './components/HoldingDialogs'
import { HoldingsPanel } from './components/HoldingsPanel'
import { ProductChips } from './components/ProductChips'
import { ProductOverviewTab } from './components/ProductOverviewTab'
import { ProductTiles } from './components/ProductTiles'
import { ProductDialogs } from './components/ProductDialogs'
import { ProductGoalAllocations } from './components/ProductGoalAllocations'
import { SnapshotDialogs } from './components/SnapshotDialogs'
import { SnapshotsPanel } from './components/SnapshotsPanel'
import { TradeDialog } from './components/TradeDialog'
import { TradesPanel } from './components/TradesPanel'
import { useHoldingActions } from './hooks/useHoldingActions'
import { useProductActions } from './hooks/useProductActions'
import { useSnapshotActions } from './hooks/useSnapshotActions'
import { useTradeDialog } from './hooks/useTradeDialog'
import { PageContainer } from '../../../components/layout/PageContainer'
import { DetailHeader, DetailMenu } from '../../../components/layout/DetailHeader'
import { UpLink } from '../../../components/layout/UpLink'
import { WRAP_ANYWHERE } from '../../../components/layout/layoutSx'
import { sortByName } from '../../../utils/sortByName'
import { useLocale } from '../../../providers/locale/useLocale'

const PRODUCT_TABS = ['overview', 'holdings', 'snapshots', 'trades'] as const
type ProductTab = (typeof PRODUCT_TABS)[number]

/** The `?tab=` of the page; anything unknown is the Overview. */
function parseTab(value: string | null): ProductTab {
  return PRODUCT_TABS.find((tab) => tab === value) ?? 'overview'
}

/**
 * Per-product detail view (F008, holding-aware since F022/ADR 0020, F049): the product with its
 * actions in one menu, its headline figures, and one section at a time from `?tab=` - value over
 * time, a card per holding, one holding's snapshots (`?holding=`) or the trades.
 */
export function InvestmentProductDetailPage() {
  const { t } = useTranslation(['investmentProducts', 'common'])
  const { id } = useParams<{ id: string }>()
  const productId = id ?? ''
  const [error, setError] = useState<string | null>(null)

  const productQuery = useInvestmentProduct(id)
  const product = productQuery.data
  const productState = useQueryState(productQuery, undefined, (err) =>
    defaultErrorMessage(err, { 404: t('investmentProducts:detail.notFound') }),
  )
  const categoriesQuery = useInvestmentCategories()
  const categories = categoriesQuery.data
  const segmentsQuery = useInvestmentSegments()
  const segments = segmentsQuery.data
  const accountsQuery = useAccounts(true)
  const accounts = accountsQuery.data
  const accountsState = useQueryState(accountsQuery, setError)
  const accountName = useMemo(() => nameLookup(accounts ?? [], (a) => a.name), [accounts])

  const holdingsQuery = useInvestmentHoldingsByProduct(id)
  const { locale } = useLocale()
  // By account name. Held back while that loads, so the default selection cannot jump.
  const holdings = useMemo(
    () =>
      holdingsQuery.data && !accountsQuery.isPending
        ? sortByName(holdingsQuery.data, (h) => accountName(h.accountId), locale)
        : undefined,
    [holdingsQuery.data, accountsQuery.isPending, accountName, locale],
  )
  const holdingsState = useQueryState(holdingsQuery, setError)
  // Open ones first, then closed, each by account name.
  const orderedHoldings = useMemo(
    () => holdings && [...holdings].sort((a, b) => Number(a.closed) - Number(b.closed)),
    [holdings],
  )

  const [searchParams, setSearchParams] = useSearchParams()
  const tab = parseTab(searchParams.get('tab'))
  function setParam(name: 'tab' | 'holding', value: string) {
    setSearchParams(
      (params) => {
        if (value) params.set(name, value)
        else params.delete(name)
        return params
      },
      { replace: true, preventScrollReset: true },
    )
  }
  const selectedHoldingId = searchParams.get('holding') ?? ''
  const setSelectedHoldingId = (holdingId: string) => setParam('holding', holdingId)
  const selectedHolding =
    orderedHoldings?.find((h) => h.id === selectedHoldingId) ?? orderedHoldings?.[0]

  const snapshotsQuery = useInvestmentSnapshots(selectedHolding?.id)
  const snapshots = snapshotsQuery.data
  const snapshotsState = useQueryState(snapshotsQuery, setError)
  const seriesQuery = useInvestmentValueSeries({ productId })
  const series = seriesQuery.data
  const seriesState = useQueryState(seriesQuery, setError)
  const tradesQuery = useTradeConfirmationLinesByProduct(productId)
  const tradesState = useQueryState(tradesQuery, setError)

  const snapshotActions = useSnapshotActions({ holdingId: selectedHolding?.id, setError })
  const tradeDialog = useTradeDialog({ product, setError })
  const productActions = useProductActions({ product, setError })
  const holdingActions = useHoldingActions({
    productId: product?.id,
    accounts,
    holdings: holdingsQuery.data,
    selectedHoldingId,
    setSelectedHoldingId,
    setError,
  })

  const { loading, loadError } = combineLoadState(productState)
  const showSkeleton = useDelayedFlag(loading)

  const points = series?.[0]?.points ?? []
  // Not a holding's account: a product can be held in several, Investments is its one parent.
  const back = { to: '/investments?tab=products', label: t('common:nav.investments') }

  // The same dismissible banner, rendered inside a dialog.
  const dismissError = () => setError(null)
  const errorBanner = <ErrorAlert message={error} onDismiss={dismissError} />

  // While any dialog is open, a save error shows inside it: the page banner sits behind it.
  const anyDialogOpen =
    tradeDialog.preset !== null ||
    snapshotActions.record.open ||
    productActions.edit.open ||
    holdingActions.add.open ||
    holdingActions.notes.edit !== null ||
    snapshotActions.remove.target !== null ||
    productActions.remove.open ||
    holdingActions.closing.target !== null ||
    holdingActions.removing.target !== null

  return (
    <PageContainer>
      {!product && <UpLink {...back} />}

      {loadError && <Alert severity="error">{loadError}</Alert>}
      {showSkeleton && (
        <Box role="status" aria-label={t('investmentProducts:detail.loading')}>
          <Skeleton variant="text" width={280} sx={{ typography: 'h4' }} />
          <Skeleton variant="rounded" height={160} sx={{ mt: 2 }} />
        </Box>
      )}

      {product && (
        <Box sx={fadeInSx}>
          <DetailHeader
            back={back}
            title={product.name}
            subtitle={
              product.ticker && product.ticker !== product.name ? product.ticker : undefined
            }
            chips={<ProductChips product={product} categories={categories} segments={segments} />}
            actions={
              <DetailMenu
                label={t('investmentProducts:detail.actions', { name: product.name })}
                items={[
                  {
                    label: t('common:actions.edit'),
                    onClick: () => productActions.edit.setOpen(true),
                  },
                  // A product is deleted only once it has no holdings.
                  ...((holdingsQuery.data?.length ?? 0) === 0
                    ? [
                        {
                          label: t('common:actions.delete'),
                          onClick: () => productActions.remove.setOpen(true),
                          danger: true,
                        },
                      ]
                    : []),
                ]}
              />
            }
          />
          {product.additionalNotes && (
            <Typography sx={{ color: 'text.secondary', mb: 2, ...WRAP_ANYWHERE }}>
              {product.additionalNotes}
            </Typography>
          )}

          <ProductGoalAllocations productId={product.id} />

          <ErrorAlert message={anyDialogOpen ? null : error} onDismiss={() => setError(null)} />

          <ProductTiles point={points.at(-1)} holdings={holdings} />

          <Tabs
            value={tab}
            onChange={(_, next: ProductTab) => setParam('tab', next === 'overview' ? '' : next)}
            variant="scrollable"
            scrollButtons={false}
            aria-label={t('investmentProducts:detail.tabs.aria')}
            sx={{ borderBottom: 1, borderColor: 'divider', mb: 3 }}
          >
            {PRODUCT_TABS.map((value) => (
              <Tab
                key={value}
                value={value}
                id={`product-tab-${value}`}
                aria-controls={`product-tabpanel-${value}`}
                label={t(`investmentProducts:detail.tabs.${value}`)}
                sx={{ textTransform: 'none', minWidth: 0 }}
              />
            ))}
          </Tabs>

          <Box
            role="tabpanel"
            id={`product-tabpanel-${tab}`}
            aria-labelledby={`product-tab-${tab}`}
          >
            {tab === 'overview' && <ProductOverviewTab points={points} state={seriesState} />}
            {tab === 'holdings' && (
              <HoldingsPanel
                holdings={orderedHoldings}
                accounts={accounts}
                state={combineLoadState(accountsState, holdingsState)}
                addDisabled={holdingActions.add.availableAccounts.length === 0}
                onAdd={holdingActions.add.openDialog}
                onTrade={tradeDialog.open}
                onEditNotes={holdingActions.notes.start}
                onClose={holdingActions.closing.ask}
                onDelete={holdingActions.removing.ask}
              />
            )}
            {tab === 'snapshots' && (
              <SnapshotsPanel
                holdings={(orderedHoldings ?? []).map((h) => ({
                  id: h.id,
                  name: accountName(h.accountId),
                }))}
                holdingId={selectedHolding?.id}
                onHoldingChange={setSelectedHoldingId}
                snapshots={snapshots}
                state={snapshotsState}
                onRecord={snapshotActions.record.openDialog}
                editing={snapshotActions.edit.editing}
                onEditingChange={snapshotActions.edit.setEditing}
                onSaveEdit={() => void snapshotActions.edit.save()}
                savingEdit={snapshotActions.edit.pending}
                onDelete={snapshotActions.remove.ask}
              />
            )}
            {tab === 'trades' && <TradesPanel lines={tradesQuery.data} state={tradesState} />}
          </Box>
        </Box>
      )}

      <SnapshotDialogs actions={snapshotActions} error={error} onDismissError={dismissError} />

      <TradeDialog
        trade={tradeDialog}
        productName={product?.name}
        accounts={accounts}
        setError={setError}
        banner={errorBanner}
      />

      <ProductDialogs
        actions={productActions}
        product={product}
        categories={categories}
        segments={segments}
        error={error}
        onDismissError={dismissError}
      />

      <HoldingDialogs
        actions={holdingActions}
        accountName={accountName}
        error={error}
        onDismissError={dismissError}
      />
    </PageContainer>
  )
}
