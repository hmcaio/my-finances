import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Stack } from '@mui/material'
import { useInvestmentCategories } from '../../api/investments/taxonomy/investmentCategoriesQueries'
import { useInvestmentSegments } from '../../api/investments/taxonomy/investmentSegmentsQueries'
import { usePaymentMethods } from '../../api/paymentMethods/paymentMethodsQueries'
import { PageSection } from '../../components/layout/PageSection'
import { InvestmentCategoriesPage } from '../investments/categories/InvestmentCategoriesPage'
import { InvestmentSegmentsPage } from '../investments/segments/InvestmentSegmentsPage'
import { PaymentMethodsPage } from '../paymentMethods/PaymentMethodsPage'

/** The three fixed lists (ADR 0028) on one tab. Their ids are the old pages' redirect anchors. */
export function SystemValuesTab() {
  const { t } = useTranslation(['paymentMethods', 'investmentCategories', 'investmentSegments'])
  const { hash } = useLocation()
  const paymentMethods = usePaymentMethods()
  const categories = useInvestmentCategories()
  const segments = useInvestmentSegments()
  // Scrolling earlier would lose the target: each list above it grows when its rows arrive.
  const settled = !paymentMethods.isPending && !categories.isPending && !segments.isPending

  useEffect(() => {
    if (settled && hash) document.getElementById(hash.slice(1))?.scrollIntoView()
  }, [settled, hash])

  return (
    <Stack sx={{ gap: 3 }}>
      <PageSection component="section" id="payment-methods" aria-label={t('paymentMethods:title')}>
        <PaymentMethodsPage embedded />
      </PageSection>
      <PageSection
        component="section"
        id="investment-categories"
        aria-label={t('investmentCategories:title')}
      >
        <InvestmentCategoriesPage embedded />
      </PageSection>
      <PageSection
        component="section"
        id="investment-segments"
        aria-label={t('investmentSegments:title')}
      >
        <InvestmentSegmentsPage embedded />
      </PageSection>
    </Stack>
  )
}
