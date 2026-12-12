import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router-dom'
import { Alert, Box, IconButton, Skeleton, Stack, Typography } from '@mui/material'
import DeleteIcon from '@mui/icons-material/Delete'
import EditIcon from '@mui/icons-material/Edit'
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
import { CurrentValueCard } from './components/CurrentValueCard'
import { HoldingDialogs } from './components/HoldingDialogs'
import { HoldingsPanel } from './components/HoldingsPanel'
import { OpeningPositionCard } from './components/OpeningPositionCard'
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
import { ValueOverTimePanel } from './components/ValueOverTimePanel'
import { PageContainer } from '../../../components/layout/PageContainer'
import { PageHeader } from '../../../components/layout/PageHeader'
import { UpLink } from '../../../components/layout/UpLink'
import { WRAP_ANYWHERE } from '../../../components/layout/layoutSx'
import { sortByName } from '../../../utils/sortByName'
import { useLocale } from '../../../providers/locale/useLocale'

/**
 * Per-product detail view (F008 spec, made holding-aware by F022/ADR 0020): the product's taxonomy
 * (with Edit/Delete - delete only once it has zero holdings), a "Holdings" panel listing every
 * account this product is held in (each with its own close/delete/notes), a holding picker when
 * there is more than one, and - for the selected holding - the current value, Buy/Sell buttons, the
 * snapshot entry form/history, the product's trade history and the value/contribution chart. This
 * is the minimum needed to keep the page usable with multiple holdings; F023 turns it into the full
 * multi-holding management page.
 *
 * Responsive (F021): section padding tightens on phones. Dialogs use `ResponsiveDialog`; the
 * snapshot history and holdings tables stay plain tables (the 1-2/3-column rule); the trades table
 * becomes a `ResponsiveTable`.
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
  const [selectedHoldingId, setSelectedHoldingId] = useState<string>('')
  const selectedHolding =
    holdings?.find((h) => h.id === selectedHoldingId) ?? holdings?.[0] ?? undefined

  const snapshotsQuery = useInvestmentSnapshots(selectedHolding?.id)
  const snapshots = snapshotsQuery.data
  const snapshotsState = useQueryState(snapshotsQuery, setError)
  const seriesQuery = useInvestmentValueSeries({ productId })
  const series = seriesQuery.data
  const seriesState = useQueryState(seriesQuery, setError)
  const tradesQuery = useTradeConfirmationLinesByProduct(productId)
  const tradesState = useQueryState(tradesQuery, setError)

  const snapshotActions = useSnapshotActions({ holdingId: selectedHolding?.id, setError })
  const tradeDialog = useTradeDialog({ holding: selectedHolding, product, setError })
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
  const selectedAccount = accounts?.find((a) => a.id === selectedHolding?.accountId)
  const selectedAccountClosed = selectedAccount?.closed ?? false
  const canTrade =
    selectedHolding !== undefined &&
    !selectedHolding.closed &&
    !selectedAccountClosed &&
    accounts !== undefined

  const points = series?.[0]?.points ?? []
  // Not the holding's account: a product can be held in several, Investments is its one parent.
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
          <PageHeader title={product.name} back={back} sx={{ mb: 1 }}>
            <Stack direction="row" sx={{ gap: 0.5 }}>
              <IconButton
                size="small"
                aria-label={t('investmentProducts:detail.editProductAria')}
                onClick={() => productActions.edit.setOpen(true)}
              >
                <EditIcon fontSize="small" />
              </IconButton>
              {(holdingsQuery.data?.length ?? 0) === 0 && (
                <IconButton
                  size="small"
                  aria-label={t('investmentProducts:detail.deleteProductAria')}
                  onClick={() => productActions.remove.setOpen(true)}
                >
                  <DeleteIcon fontSize="small" />
                </IconButton>
              )}
            </Stack>
          </PageHeader>
          {product.additionalNotes && (
            <Typography sx={{ color: 'text.secondary', mb: 2, ...WRAP_ANYWHERE }}>
              {product.additionalNotes}
            </Typography>
          )}

          <ProductGoalAllocations productId={product.id} />

          <ErrorAlert message={anyDialogOpen ? null : error} onDismiss={() => setError(null)} />

          <HoldingsPanel
            holdings={holdings}
            state={combineLoadState(accountsState, holdingsState)}
            accountName={accountName}
            selectedId={selectedHolding?.id}
            addDisabled={holdingActions.add.availableAccounts.length === 0}
            onAdd={holdingActions.add.openDialog}
            onSelect={setSelectedHoldingId}
            onEditNotes={holdingActions.notes.start}
            onClose={holdingActions.closing.ask}
            onDelete={holdingActions.removing.ask}
          />

          {selectedHolding && (
            <>
              {/* Side by side from `sm` up (tablet and desktop), stacked on mobile. `minmax(0, ...)`
                  lets each column shrink below its 520px cap, so a narrow tablet never overflows. */}
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 520px))' },
                  gap: 3,
                  mb: 3,
                }}
              >
                <CurrentValueCard
                  holding={selectedHolding}
                  accountName={selectedAccount?.name}
                  canTrade={canTrade}
                  onTrade={tradeDialog.open}
                />

                <OpeningPositionCard holding={selectedHolding} />
              </Box>

              <SnapshotsPanel
                snapshots={snapshots}
                state={snapshotsState}
                onRecord={snapshotActions.record.openDialog}
                editing={snapshotActions.edit.editing}
                onEditingChange={snapshotActions.edit.setEditing}
                onSaveEdit={() => void snapshotActions.edit.save()}
                savingEdit={snapshotActions.edit.pending}
                onDelete={snapshotActions.remove.ask}
              />
            </>
          )}

          <ValueOverTimePanel points={points} state={seriesState} />

          <TradesPanel lines={tradesQuery.data} state={tradesState} />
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
