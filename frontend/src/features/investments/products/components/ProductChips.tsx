import { useTranslation } from 'react-i18next'
import { Chip } from '@mui/material'
import type { InvestmentProduct } from '../../../../api/investments/products/investmentProducts'
import type { InvestmentCategory } from '../../../../api/investments/taxonomy/investmentCategories'
import type { InvestmentSegment } from '../../../../api/investments/taxonomy/investmentSegments'
import { toneSx } from '../../../../components/display/toneSx'
import { translateSeedName } from '../../../../i18n/seedNames'

interface ProductChipsProps {
  product: InvestmentProduct
  categories: InvestmentCategory[] | undefined
  segments: InvestmentSegment[] | undefined
}

/** What a product is: its category and sub-category, and its segment (FIIs). */
export function ProductChips({ product, categories, segments }: ProductChipsProps) {
  const { t } = useTranslation()
  const category = categories?.find((c) => c.id === product.investmentCategoryId)
  const subcategory = category?.subcategories.find((s) => s.id === product.investmentSubcategoryId)
  const segment = segments?.find((s) => s.id === product.segmentId)
  const kind = [
    category && translateSeedName('investmentCategories', category.name, t),
    subcategory && translateSeedName('investmentSubcategories', subcategory.name, t),
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <>
      {kind && <Chip size="small" label={kind} sx={toneSx('grey')} />}
      {segment && (
        <Chip
          size="small"
          label={translateSeedName('investmentSegments', segment.name, t)}
          sx={toneSx('grey')}
        />
      )}
    </>
  )
}
