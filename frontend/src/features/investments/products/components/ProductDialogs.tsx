import { useTranslation } from 'react-i18next'
import type { InvestmentCategory } from '../../../../api/investments/taxonomy/investmentCategories'
import type { InvestmentProduct } from '../../../../api/investments/products/investmentProducts'
import type { InvestmentSegment } from '../../../../api/investments/taxonomy/investmentSegments'
import { ConfirmDialog } from '../../../../components/feedback/ConfirmDialog'
import { ErrorAlert } from '../../../../components/feedback/ErrorAlert'
import { DialogHeader, ResponsiveDialog } from '../../../../components/feedback/ResponsiveDialog'
import { InvestmentProductForm } from './InvestmentProductForm'
import type { ProductActions } from '../hooks/useProductActions'

interface ProductDialogsProps {
  actions: ProductActions
  product: InvestmentProduct | undefined
  categories: InvestmentCategory[] | undefined
  segments: InvestmentSegment[] | undefined
  /** The page's error, shown inside the dialogs (the page banner is behind them). */
  error: string | null
  onDismissError: () => void
}

/** The edit-product dialog and the delete-product confirmation. */
export function ProductDialogs({
  actions,
  product,
  categories,
  segments,
  error,
  onDismissError,
}: ProductDialogsProps) {
  const { t } = useTranslation(['investmentProducts', 'common'])
  const { edit, remove } = actions
  return (
    <>
      <ResponsiveDialog
        open={edit.open}
        onClose={edit.pending ? undefined : () => edit.setOpen(false)}
        maxWidth="sm"
        fullWidth
      >
        <DialogHeader
          title={t('investmentProducts:detail.editProductDialogTitle')}
          onClose={() => edit.setOpen(false)}
          busy={edit.pending}
        />
        {product && categories && (
          <InvestmentProductForm
            dialog
            banner={<ErrorAlert message={error} onDismiss={onDismissError} />}
            categories={categories}
            segments={segments ?? []}
            initial={{
              name: product.name,
              categoryId: product.investmentCategoryId,
              subcategoryId: product.investmentSubcategoryId ?? '',
              additionalNotes: product.additionalNotes ?? '',
              ticker: product.ticker ?? '',
              segmentId: product.segmentId ?? '',
            }}
            submitLabel={t('common:actions.save')}
            submitting={edit.pending}
            onSubmit={(values) => void edit.save(values)}
            onCancel={() => edit.setOpen(false)}
          />
        )}
      </ResponsiveDialog>

      <ConfirmDialog
        open={remove.open}
        title={t('investmentProducts:detail.deleteProductTitle', { name: product?.name })}
        body={t('investmentProducts:detail.deleteProductBody')}
        confirmLabel={t('investmentProducts:detail.deleteProductConfirm')}
        danger
        loading={remove.pending}
        error={error}
        onDismissError={onDismissError}
        onConfirm={() => void remove.confirm()}
        onCancel={() => remove.setOpen(false)}
      />
    </>
  )
}
