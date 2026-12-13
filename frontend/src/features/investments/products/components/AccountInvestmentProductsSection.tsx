import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link as RouterLink } from 'react-router-dom'
import { Box, Button, Link as MuiLink, Skeleton, Stack, Typography } from '@mui/material'
import { useInvestmentCategories } from '../../../../api/investments/taxonomy/investmentCategoriesQueries'
import type { SnapshotSheetRow } from '../../../../api/investments/products/investmentSnapshotSheet'
import { useSnapshotSheet } from '../../../../api/investments/products/investmentSnapshotSheetQueries'
import { useCreateInvestmentProduct } from '../../../../api/investments/products/investmentProductsQueries'
import { useInvestmentProducts } from '../../../../api/investments/products/investmentProductsQueries'
import { useInvestmentSegments } from '../../../../api/investments/taxonomy/investmentSegmentsQueries'
import { NEUTRAL_BUTTON } from '../../../../components/display/cardSx'
import { SnapshotChip } from '../../../../components/display/SnapshotChip'
import { TitledCard } from '../../../../components/display/TitledCard'
import { ErrorAlert } from '../../../../components/feedback/ErrorAlert'
import { DialogHeader, ResponsiveDialog } from '../../../../components/feedback/ResponsiveDialog'
import { LoadFailedNotice } from '../../../../components/feedback/LoadFailedNotice'
import { combineLoadState, useQueryState } from '../../../../hooks/queryState'
import { useDelayedFlag } from '../../../../hooks/useDelayedFlag'
import { useLocale } from '../../../../providers/locale/useLocale'
import { useAction } from '../../../../hooks/useAction'
import { formatMoney } from '../../../../i18n/format'
import { translateSeedName } from '../../../../i18n/seedNames'
import { nameLookup } from '../../../../utils/nameLookup'
import { InvestmentProductForm, type InvestmentProductFormValues } from './InvestmentProductForm'
import { VISUALLY_HIDDEN_SX, WRAP_ANYWHERE } from '../../../../components/layout/layoutSx'
import { sortByName } from '../../../../utils/sortByName'

interface AccountInvestmentProductsSectionProps {
  /** The INVESTMENT account whose holdings are listed. */
  accountId: string
  /** A closed account takes no new products (F008 spec). */
  accountClosed: boolean
}

/**
 * What one INVESTMENT account holds (F022/ADR 0020, F049): its open holdings from the snapshot
 * sheet read, each with its latest value and date, linking to the product's page for management.
 * Product creation still happens here (it asks for one account, creating the product and its first
 * holding together).
 */
export function AccountInvestmentProductsSection({
  accountId,
  accountClosed,
}: AccountInvestmentProductsSectionProps) {
  const { t } = useTranslation(['investmentProducts', 'common'])
  const { locale } = useLocale()
  const [error, setError] = useState<string | null>(null)
  const sheetQuery = useSnapshotSheet()
  const sheetState = useQueryState(sheetQuery, setError)
  const productsQuery = useInvestmentProducts()
  const products = productsQuery.data
  const productsState = useQueryState(productsQuery, setError)
  const categoriesQuery = useInvestmentCategories()
  const categories = categoriesQuery.data
  const categoriesState = useQueryState(categoriesQuery, setError)
  const segmentsQuery = useInvestmentSegments()
  const segments = segmentsQuery.data
  const createMutation = useCreateInvestmentProduct()

  const rows = useMemo(
    () =>
      sheetQuery.data &&
      sortByName(
        sheetQuery.data.filter((row) => row.accountId === accountId),
        (row) => row.productName,
        locale,
      ),
    [sheetQuery.data, accountId, locale],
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

  // Rows show only once every name can be resolved. Retry clears the stale banner and reloads what
  // failed.
  const listState = combineLoadState(categoriesState, productsState, sheetState)
  const showSkeleton = useDelayedFlag(listState.loading)
  function retry() {
    setError(null)
    listState.reload()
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

  function renderRow(row: SnapshotSheetRow) {
    const product = productOf(row.productId)
    const kind = product
      ? [
          categoryName(product.investmentCategoryId),
          product.investmentSubcategoryId && subcategoryName(product.investmentSubcategoryId),
        ]
          .filter(Boolean)
          .join(' · ')
      : ''
    return (
      <Stack
        component="li"
        key={row.holdingId}
        direction="row"
        sx={{
          flexWrap: 'wrap',
          alignItems: 'center',
          columnGap: 1.5,
          rowGap: 0.5,
          py: 1.5,
          '& + &': { borderTop: 1, borderColor: 'divider' },
        }}
      >
        <Box sx={{ flex: '1 1 140px', minWidth: 0 }}>
          <MuiLink
            component={RouterLink}
            to={`/investment-products/${row.productId}`}
            color="inherit"
            underline="hover"
            sx={{ display: 'block', fontSize: 14, fontWeight: 600, ...WRAP_ANYWHERE }}
          >
            {row.productName}
          </MuiLink>
          <Typography
            variant="caption"
            component="div"
            sx={{ color: 'text.secondary', ...WRAP_ANYWHERE }}
          >
            {kind}
          </Typography>
        </Box>
        {/* A phone keeps only the chip that asks for something. */}
        <Box sx={{ display: row.needsSnapshot ? 'block' : { xs: 'none', sm: 'block' } }}>
          <SnapshotChip date={row.latestSnapshot?.date ?? null} needsSnapshot={row.needsSnapshot} />
        </Box>
        <Typography sx={{ fontSize: 14, fontWeight: 600 }}>
          {row.latestSnapshot ? formatMoney(row.latestSnapshot.balance, locale) : '-'}
        </Typography>
      </Stack>
    )
  }

  function content() {
    if (listState.loadError) {
      return <LoadFailedNotice message={listState.loadError} onRetry={retry} />
    }
    if (listState.loading || !rows) {
      return (
        showSkeleton && (
          <Box role="status">
            <Box component="span" sx={VISUALLY_HIDDEN_SX}>
              {t('common:loading')}
            </Box>
            <Skeleton variant="text" sx={{ typography: 'h5' }} />
            <Skeleton variant="text" sx={{ typography: 'h5' }} />
          </Box>
        )
      )
    }
    if (rows.length === 0) {
      return (
        <Typography sx={{ color: 'text.secondary' }}>
          {t('investmentProducts:section.emptyList')}
        </Typography>
      )
    }
    return (
      <Box
        component="ul"
        aria-label={t('investmentProducts:section.aria')}
        sx={{ listStyle: 'none', m: 0, p: 0 }}
      >
        {rows.map(renderRow)}
      </Box>
    )
  }

  return (
    <TitledCard
      title={t('investmentProducts:section.title')}
      action={
        !accountClosed && (
          <Button {...NEUTRAL_BUTTON} onClick={openAddDialog}>
            {t('investmentProducts:section.addAction')}
          </Button>
        )
      }
    >
      <ErrorAlert message={addDialogOpen ? null : error} onDismiss={() => setError(null)} />

      {content()}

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
    </TitledCard>
  )
}
