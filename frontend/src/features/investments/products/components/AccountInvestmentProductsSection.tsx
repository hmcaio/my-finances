import { useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link as RouterLink } from 'react-router-dom'
import {
  Box,
  Button,
  Chip,
  Link as MuiLink,
  Paper,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material'
import { useInvestmentCategories } from '../../../../api/investments/taxonomy/investmentCategoriesQueries'
import { useInvestmentHoldingsByAccount } from '../../../../api/investments/products/investmentHoldingsQueries'
import type { InvestmentHolding } from '../../../../api/investments/products/investmentHoldings'
import { useCreateInvestmentProduct } from '../../../../api/investments/products/investmentProductsQueries'
import { useInvestmentProducts } from '../../../../api/investments/products/investmentProductsQueries'
import { useInvestmentSegments } from '../../../../api/investments/taxonomy/investmentSegmentsQueries'
import { ErrorAlert } from '../../../../components/feedback/ErrorAlert'
import { DialogHeader, ResponsiveDialog } from '../../../../components/feedback/ResponsiveDialog'
import {
  ResponsiveTable,
  type ResponsiveColumn,
} from '../../../../components/table/ResponsiveTable'
import { combineLoadState, useQueryState } from '../../../../hooks/queryState'
import { useLocale } from '../../../../providers/locale/useLocale'
import { useAction } from '../../../../hooks/useAction'
import { formatDate, formatMoney } from '../../../../i18n/format'
import { translateSeedName } from '../../../../i18n/seedNames'
import { nameLookup } from '../../../../utils/nameLookup'
import { InvestmentProductForm, type InvestmentProductFormValues } from './InvestmentProductForm'
import { WRAP_ANYWHERE } from '../../../../components/layout/layoutSx'
import { sortByName } from '../../../../utils/sortByName'

interface AccountInvestmentProductsSectionProps {
  /** The INVESTMENT account whose holdings are listed. */
  accountId: string
  /** A closed account takes no new products (F008 spec). */
  accountClosed: boolean
}

/**
 * The holdings in one INVESTMENT account (F022 spec, ADR 0020): a read-only table of product name
 * (joined client-side from the products list), category/sub-category, latest value and status,
 * linking out to the product's own page for management. Product creation still happens here (it
 * still asks for one account, creating the product and its first holding together) - closing,
 * deleting and adding further holdings all moved to `InvestmentProductDetailPage`.
 *
 * Responsive (F021): `ResponsiveTable` embedded in the account detail page's own outlined
 * "Products" section (cards below `sm`, Sub-category hidden on tablet behind the row expander).
 */
export function AccountInvestmentProductsSection({
  accountId,
  accountClosed,
}: AccountInvestmentProductsSectionProps) {
  const { t } = useTranslation(['investmentProducts', 'common'])
  const { locale } = useLocale()
  const [error, setError] = useState<string | null>(null)
  const holdingsQuery = useInvestmentHoldingsByAccount(accountId)
  const holdingsState = useQueryState(holdingsQuery, setError)
  const productsQuery = useInvestmentProducts()
  const products = productsQuery.data
  const productsState = useQueryState(productsQuery, setError)
  const categoriesQuery = useInvestmentCategories()
  const categories = categoriesQuery.data
  const categoriesState = useQueryState(categoriesQuery, setError)
  const segmentsQuery = useInvestmentSegments()
  const segments = segmentsQuery.data
  const createMutation = useCreateInvestmentProduct()

  const productName = useMemo(() => nameLookup(products ?? [], (p) => p.name), [products])
  const holdings = useMemo(
    () =>
      holdingsQuery.data && sortByName(holdingsQuery.data, (h) => productName(h.productId), locale),
    [holdingsQuery.data, productName, locale],
  )
  const productOf = useMemo(() => {
    const map = new Map((products ?? []).map((p) => [p.id, p]))
    return (productId: string) => map.get(productId)
  }, [products])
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

  const [addDialogOpen, setAddDialogOpen] = useState(false)
  const addAction = useAction(setError)
  // Bumped on each open so the dialog's form mounts with fresh state.
  const [formKey, setFormKey] = useState(0)

  // One load state for the table plus the names behind it: rows show only once every name can be
  // resolved. Retry clears the stale banner and reloads what failed.
  const tableState = combineLoadState(categoriesState, productsState, holdingsState)
  function retry() {
    setError(null)
    tableState.reload()
  }

  function openAddDialog() {
    setError(null)
    setFormKey((n) => n + 1)
    setAddDialogOpen(true)
  }

  function closeAddDialog() {
    setAddDialogOpen(false)
    setError(null)
  }

  async function handleAdd(values: InvestmentProductFormValues) {
    const added = await addAction.run(() =>
      createMutation.mutateAsync({
        accountId,
        investmentCategoryId: values.categoryId,
        investmentSubcategoryId: values.subcategoryId || undefined,
        name: values.name,
        additionalNotes: values.additionalNotes || undefined,
        ticker: values.ticker || undefined,
        segmentId: values.segmentId || undefined,
        openingPosition: values.openingPosition,
      }),
    )
    if (added) setAddDialogOpen(false)
  }

  function productLink(holding: InvestmentHolding) {
    return (
      <MuiLink
        component={RouterLink}
        to={`/investment-products/${holding.productId}`}
        underline="hover"
      >
        {productName(holding.productId)}
      </MuiLink>
    )
  }

  function statusChips(holding: InvestmentHolding) {
    return (
      <>
        {holding.closed ? (
          <Chip label={t('investmentProducts:detail.statusClosed')} size="small" />
        ) : (
          <Chip label={t('investmentProducts:detail.statusOpen')} size="small" color="success" />
        )}
        {holding.needsSnapshot && (
          <Tooltip title={t('investmentProducts:section.needsSnapshotTooltip')}>
            <Chip
              label={t('investmentProducts:detail.needsSnapshotChip')}
              size="small"
              color="warning"
              sx={{ ml: 1 }}
            />
          </Tooltip>
        )}
      </>
    )
  }

  const columns: ResponsiveColumn<InvestmentHolding>[] = [
    {
      key: 'product',
      header: t('investmentProducts:section.columns.product'),
      render: productLink,
    },
    {
      key: 'category',
      header: t('investmentProducts:section.columns.category'),
      render: (h) => {
        const product = productOf(h.productId)
        return product ? categoryName(product.investmentCategoryId) : ''
      },
    },
    {
      key: 'subcategory',
      header: t('investmentProducts:section.columns.subcategory'),
      tabletPriority: 'low',
      render: (h) => {
        const product = productOf(h.productId)
        return product?.investmentSubcategoryId
          ? subcategoryName(product.investmentSubcategoryId)
          : '-'
      },
    },
    {
      key: 'latestValue',
      header: t('investmentProducts:section.columns.latestValue'),
      align: 'right',
      render: (h) =>
        h.latestSnapshot ? (
          <Tooltip
            title={t('investmentProducts:section.snapshotTooltip', {
              date: formatDate(h.latestSnapshot.date, locale),
            })}
          >
            <span>{formatMoney(h.latestSnapshot.balance, locale)}</span>
          </Tooltip>
        ) : (
          '-'
        ),
    },
    { key: 'status', header: t('investmentProducts:section.columns.status'), render: statusChips },
  ]

  // The card leads with the product name (linked) and its status, then category/sub-category, then
  // the latest value.
  function renderCard(holding: InvestmentHolding, actions: ReactNode) {
    const product = productOf(holding.productId)
    return (
      <Paper variant="outlined" sx={{ p: 1.5 }}>
        <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 2, flexWrap: 'wrap' }}>
          <Typography variant="subtitle1" component="div" sx={WRAP_ANYWHERE}>
            {productLink(holding)}
          </Typography>
          {statusChips(holding)}
        </Stack>
        <Typography variant="body2" sx={{ color: 'text.secondary', ...WRAP_ANYWHERE }}>
          {product ? categoryName(product.investmentCategoryId) : ''}
          {product?.investmentSubcategoryId
            ? ` · ${subcategoryName(product.investmentSubcategoryId)}`
            : ''}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {holding.latestSnapshot
            ? t('investmentProducts:section.cardLatestValueLine', {
                value: formatMoney(holding.latestSnapshot.balance, locale),
              })
            : t('investmentProducts:section.cardNoSnapshot')}
        </Typography>
        {actions && (
          <Stack direction="row" sx={{ justifyContent: 'flex-end', mt: 1 }}>
            {actions}
          </Stack>
        )}
      </Paper>
    )
  }

  return (
    <Box>
      <Stack direction="row" sx={{ justifyContent: 'flex-end', mb: 2 }}>
        {!accountClosed && (
          <Button variant="contained" onClick={openAddDialog}>
            {t('investmentProducts:section.addButton')}
          </Button>
        )}
      </Stack>

      <ErrorAlert message={addDialogOpen ? null : error} onDismiss={() => setError(null)} />

      <ResponsiveTable
        aria-label={t('investmentProducts:section.aria')}
        embedded
        columns={columns}
        rows={holdings}
        getRowKey={(h) => h.id}
        state={tableState}
        onRetry={retry}
        renderCard={renderCard}
        emptyMessage={t('investmentProducts:section.emptyList')}
      />

      <ResponsiveDialog open={addDialogOpen} onClose={closeAddDialog} maxWidth="sm" fullWidth>
        <DialogHeader
          title={t('investmentProducts:section.addDialogTitle')}
          onClose={closeAddDialog}
          busy={addAction.pending}
        />
        {categories && (
          <InvestmentProductForm
            key={formKey}
            dialog
            banner={<ErrorAlert message={error} onDismiss={() => setError(null)} />}
            categories={categories}
            segments={segments ?? []}
            submitLabel={t('investmentProducts:section.addButton')}
            submitting={addAction.pending}
            onSubmit={(values) => void handleAdd(values)}
            onCancel={closeAddDialog}
          />
        )}
      </ResponsiveDialog>
    </Box>
  )
}
