import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Button,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Select,
  TextField,
} from '@mui/material'
import { useAccounts } from '../../../api/accounts/accountsQueries'
import { useCategories } from '../../../api/categories/categoriesQueries'
import { useRegisterDividend } from '../../../api/investments/fii/fiiDividendsQueries'
import { useInvestmentHoldingsByProduct } from '../../../api/investments/products/investmentHoldingsQueries'
import type { InvestmentProduct } from '../../../api/investments/products/investmentProducts'
import { usePaymentMethods } from '../../../api/paymentMethods/paymentMethodsQueries'
import { ErrorAlert } from '../../../components/feedback/ErrorAlert'
import { FormGrid, ResponsiveDialog } from '../../../components/feedback/ResponsiveDialog'
import { useAction } from '../../../hooks/useAction'
import { translateSeedName } from '../../../i18n/seedNames'
import { today } from '../../../utils/localDate'
import { nameLookup } from '../../../utils/nameLookup'
import { FORM_GRID_FULL_ROW } from '../../../components/layout/layoutSx'
import { DateField } from '../../../components/inputs/DateField'
import { sortByName } from '../../../utils/sortByName'
import { useLocale } from '../../../providers/locale/useLocale'

interface RegisterDividendDialogProps {
  open: boolean
  onClose: () => void
  /** Every product classified under the "REITs (FIIs)" sub-category - the ticker picker. */
  fiiProducts: InvestmentProduct[]
}

/**
 * The dedicated "Register Dividend" form (F026 spec): faster than the generic transaction form
 * for the actual recurring workflow - a ticker/holding picker pre-filtered to FII holdings,
 * amount and date. Still creates a plain `Transaction` in the dedicated dividend category, tagged
 * with the chosen holding (the XOR invariant `TransactionService` enforces).
 *
 * <p>The spec's field list ("FII/holding picker, amount, date") doesn't account for the fact that
 * a `Transaction` always also needs a cash-destination `accountId` (never the `INVESTMENT`
 * account itself - `TransactionService` rejects that type) and a `paymentMethodId`, exactly like
 * any other income transaction; both are additional required pickers here, not asked for in the
 * spec but structurally unavoidable.
 */
export function RegisterDividendDialog({
  open,
  onClose,
  fiiProducts,
}: RegisterDividendDialogProps) {
  const { t } = useTranslation(['fii', 'common'])
  const [error, setError] = useState<string | null>(null)
  const categoriesQuery = useCategories()
  const dividendCategory = categoriesQuery.data?.find((c) => c.dividendCategory)
  const accountsQuery = useAccounts()
  const accounts = (accountsQuery.data ?? []).filter((a) => a.type !== 'INVESTMENT')
  // Unfiltered - a holding's accountId always points at an INVESTMENT account, excluded above.
  const holdingAccountName = useMemo(
    () => nameLookup(accountsQuery.data ?? [], (a) => a.name),
    [accountsQuery.data],
  )
  const paymentMethodsQuery = usePaymentMethods()
  const paymentMethods = paymentMethodsQuery.data ?? []
  const registerDividend = useRegisterDividend()

  const [productId, setProductId] = useState('')
  const holdingsQuery = useInvestmentHoldingsByProduct(productId || undefined)
  const { locale } = useLocale()
  const holdings = sortByName(
    holdingsQuery.data?.filter((h) => !h.closed) ?? [],
    (h) => holdingAccountName(h.accountId),
    locale,
  )
  const [holdingId, setHoldingId] = useState('')
  const [accountId, setAccountId] = useState('')
  const [paymentMethodId, setPaymentMethodId] = useState('')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(today())
  const [description, setDescription] = useState('')
  const saveAction = useAction(setError)

  const selectedProduct = fiiProducts.find((p) => p.id === productId)

  function reset() {
    setProductId('')
    setHoldingId('')
    setAccountId('')
    setPaymentMethodId('')
    setAmount('')
    setDate(today())
    setDescription('')
    setError(null)
  }

  function handleClose() {
    reset()
    onClose()
  }

  function changeProduct(next: string) {
    setProductId(next)
    setHoldingId('')
  }

  async function handleSubmit() {
    if (!dividendCategory || !holdingId || !accountId || !paymentMethodId || !amount) return
    const registered = await saveAction.run(() =>
      registerDividend.mutateAsync({
        date,
        amount: Number(amount),
        categoryId: dividendCategory.id,
        accountId,
        paymentMethodId,
        description:
          description.trim() ||
          t('registerDialog.defaultDescription', {
            ticker: selectedProduct?.ticker ?? selectedProduct?.name ?? '',
          }),
        investmentHoldingId: holdingId,
      }),
    )
    if (registered) handleClose()
  }

  const canSubmit = Boolean(
    dividendCategory && holdingId && accountId && paymentMethodId && Number(amount) > 0 && date,
  )

  return (
    <ResponsiveDialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
      <DialogTitle>{t('registerDialog.title')}</DialogTitle>
      <DialogContent>
        <ErrorAlert message={error} onDismiss={() => setError(null)} />
        <FormGrid>
          <Select
            size="small"
            displayEmpty
            value={productId}
            onChange={(e) => changeProduct(e.target.value)}
            aria-label={t('registerDialog.tickerAria')}
          >
            <MenuItem value="" disabled>
              {t('registerDialog.tickerPlaceholder')}
            </MenuItem>
            {fiiProducts.map((product) => (
              <MenuItem key={product.id} value={product.id}>
                {product.ticker ?? product.name}
              </MenuItem>
            ))}
          </Select>
          <Select
            size="small"
            displayEmpty
            value={holdingId}
            onChange={(e) => setHoldingId(e.target.value)}
            disabled={!productId}
            aria-label={t('registerDialog.holdingAria')}
          >
            <MenuItem value="" disabled>
              {t('registerDialog.holdingPlaceholder')}
            </MenuItem>
            {holdings.map((holding) => (
              <MenuItem key={holding.id} value={holding.id}>
                {holdingAccountName(holding.accountId)}
              </MenuItem>
            ))}
          </Select>
          <TextField
            label={t('registerDialog.amountLabel')}
            size="small"
            type="number"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            slotProps={{ htmlInput: { min: 0, step: '0.01' } }}
          />
          <DateField
            label={t('registerDialog.dateLabel')}
            size="small"
            value={date}
            onChange={setDate}
          />
          <Select
            size="small"
            displayEmpty
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            aria-label={t('registerDialog.accountAria')}
          >
            <MenuItem value="" disabled>
              {t('registerDialog.accountPlaceholder')}
            </MenuItem>
            {accounts.map((account) => (
              <MenuItem key={account.id} value={account.id}>
                {account.name}
              </MenuItem>
            ))}
          </Select>
          <Select
            size="small"
            displayEmpty
            value={paymentMethodId}
            onChange={(e) => setPaymentMethodId(e.target.value)}
            aria-label={t('registerDialog.paymentMethodAria')}
          >
            <MenuItem value="" disabled>
              {t('registerDialog.paymentMethodPlaceholder')}
            </MenuItem>
            {paymentMethods.map((paymentMethod) => (
              <MenuItem key={paymentMethod.id} value={paymentMethod.id}>
                {translateSeedName('paymentMethods', paymentMethod.name, t)}
              </MenuItem>
            ))}
          </Select>
          <TextField
            label={t('registerDialog.descriptionLabel')}
            size="small"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            sx={FORM_GRID_FULL_ROW}
          />
        </FormGrid>
      </DialogContent>
      <DialogActions>
        <Button onClick={handleClose} disabled={saveAction.pending}>
          {t('common:actions.cancel')}
        </Button>
        <Button
          variant="contained"
          disabled={saveAction.pending || !canSubmit}
          onClick={() => void handleSubmit()}
        >
          {t('registerDialog.registerButton')}
        </Button>
      </DialogActions>
    </ResponsiveDialog>
  )
}
