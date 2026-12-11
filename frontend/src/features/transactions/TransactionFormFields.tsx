import type { Ref } from 'react'
import { MenuItem, Select, TextField } from '@mui/material'
import { useTranslation } from 'react-i18next'
import type { Account } from '../../api/accounts/accounts'
import type { Category, CategoryType } from '../../api/categories/categories'
import type { PaymentMethod } from '../../api/paymentMethods/paymentMethods'
import type {
  FuelType,
  TransactionDescriptionSuggestion,
} from '../../api/transactions/transactions'
import type { Vehicle } from '../../api/vehicles/vehicles'
import { DescriptionAutocomplete } from '../../components/inputs/DescriptionAutocomplete'
import type { DescriptionSuggestion } from '../../utils/descriptionSuggestions'
import type { TransactionOffer } from '../ledger/lib/entryDraft'
import { translateSeedName } from '../../i18n/seedNames'
import { FUEL_TYPES, fuelTypeLabel } from '../../utils/fuelType'
import { EMPTY_FUEL_FIELDS, type TransactionFormValues } from './transactionForm'
import { SELECT_MIN_WIDTH } from '../../components/layout/layoutSx'
import { FORM_GRID_FULL_ROW } from '../../components/layout/layoutSx'
import { offeredOrEmpty } from '../../utils/selectValue'
import { DateField } from '../../components/inputs/DateField'
import { NotesField } from '../../components/inputs/NotesField'
import { BIG_AMOUNT_SX } from '../../components/inputs/amountSx'

interface TransactionFormFieldsProps {
  form: TransactionFormValues
  onChange: (patch: Partial<TransactionFormValues>) => void
  categories: Category[] | undefined
  /** Accounts the form may offer (open, non-investment); the page decides. */
  accounts: Account[]
  paymentMethods: PaymentMethod[] | undefined
  /** F024: offered only while the selected category is the fuel category. */
  vehicles: Vehicle[] | undefined
  /** F040: offers only the categories of this type (Expense or Income); omit to offer every one. */
  type?: CategoryType
  /** The amount input, for an explicit `focus()` (F040: after "Add and new"). */
  amountInputRef?: Ref<HTMLInputElement>
  /** F042: the description suggestions, newest first; `undefined` while loading or failed. */
  suggestions?: TransactionDescriptionSuggestion[]
  /** F042: a picked suggestion, with what this form offers so only those values are filled. */
  onPickSuggestion?: (
    suggestion: DescriptionSuggestion<TransactionDescriptionSuggestion>,
    offer: TransactionOffer,
  ) => void
  /** F045: what a pick of a row would fill, for its caption. */
  suggestionFills?: (
    row: TransactionDescriptionSuggestion,
    offer: TransactionOffer,
  ) => Partial<TransactionFormValues>
  /** Changes when the form starts a new entry, to hide the notes again. */
  entryNumber?: number
}

/**
 * The transaction inputs, in the order the user fills them (F045): Amount, Description, Date,
 * Account, Payment method, Category, then the fuel fields and the notes. It renders the fields
 * only: the parent supplies the `FormGrid` (Amount, Description and notes span it) and buttons.
 *
 * <p>F024 (ADR 0021): selecting the fuel category reveals vehicle/fuel type/liters/price-per-liter
 * (mandatory) and km-since-last-fill/odometer (optional); selecting any other category clears them
 * (mirrors the backend rejecting the mismatch, so the form never submits an invalid combination).
 */
export function TransactionFormFields({
  form,
  onChange,
  categories,
  accounts,
  paymentMethods,
  vehicles,
  type,
  amountInputRef,
  suggestions,
  onPickSuggestion,
  suggestionFills,
  entryNumber = 0,
}: TransactionFormFieldsProps) {
  const { t } = useTranslation(['transactions', 'common'])
  // The dividend category needs a holding, which only a dividend being edited has (issue #321).
  const categoryOptions = categories?.filter(
    (c) => (!type || c.type === type) && (!c.dividendCategory || form.investmentHoldingId !== ''),
  )
  const selectedCategory = categoryOptions?.find((c) => c.id === form.categoryId)
  const isFuelCategory = selectedCategory?.fuelCategory ?? false

  const categoryName = (id: string) => {
    const category = categories?.find((c) => c.id === id)
    return category ? translateSeedName('categories', category.name, t) : ''
  }
  const offer: TransactionOffer = {
    categories: categoryOptions ?? [],
    accountIds: accounts.map((a) => a.id),
    paymentMethodIds: paymentMethods?.map((p) => p.id) ?? [],
    vehicleIds: vehicles?.map((v) => v.id) ?? [],
  }

  /** "Fills Groceries · Main Checking · Debit card", or nothing when a pick fills no field. */
  function caption(row: TransactionDescriptionSuggestion): string {
    const fills = suggestionFills?.(row, offer) ?? {}
    const paymentMethod = paymentMethods?.find((p) => p.id === fills.paymentMethodId)
    const values = [
      fills.categoryId && categoryName(fills.categoryId),
      accounts.find((a) => a.id === fills.accountId)?.name,
      paymentMethod && translateSeedName('paymentMethods', paymentMethod.name, t),
      vehicles?.find((v) => v.id === fills.vehicleId)?.name,
      fills.fuelType && fuelTypeLabel(fills.fuelType as FuelType, t),
    ].filter(Boolean)
    return values.length > 0 ? t('common:suggestion.fills', { values: values.join(' · ') }) : ''
  }

  function handleCategoryChange(categoryId: string) {
    const category = categories?.find((c) => c.id === categoryId)
    onChange(category?.fuelCategory ? { categoryId } : { categoryId, ...EMPTY_FUEL_FIELDS })
  }

  return (
    <>
      <TextField
        label={t('transactions:form.amountLabel')}
        type="number"
        required
        autoFocus
        inputRef={amountInputRef}
        value={form.amount}
        onChange={(e) => onChange({ amount: e.target.value })}
        slotProps={{ htmlInput: { step: '0.01', min: '0.01' } }}
        sx={BIG_AMOUNT_SX}
      />
      <DescriptionAutocomplete
        label={t('transactions:form.descriptionLabel')}
        required
        value={form.description}
        onChange={(description) => onChange({ description })}
        rows={suggestions}
        isValid={(row) => offer.categories.some((c) => c.id === row.categoryId)}
        isPreferred={(row) => row.categoryId === form.categoryId}
        secondaryText={caption}
        onPick={(suggestion) => onPickSuggestion?.(suggestion, offer)}
        sx={FORM_GRID_FULL_ROW}
      />
      <DateField
        label={t('transactions:form.dateLabel')}
        size="small"
        required
        value={form.date}
        onChange={(date) => onChange({ date })}
      />
      <Select
        size="small"
        displayEmpty
        required
        value={offeredOrEmpty(accounts, form.accountId)}
        onChange={(e) => onChange({ accountId: e.target.value })}
        aria-label={t('transactions:form.accountAria')}
        sx={SELECT_MIN_WIDTH}
      >
        <MenuItem value="" disabled>
          {`${t('transactions:form.accountPlaceholder')} *`}
        </MenuItem>
        {accounts.map((a) => (
          <MenuItem key={a.id} value={a.id}>
            {a.name}
          </MenuItem>
        ))}
      </Select>
      <Select
        size="small"
        displayEmpty
        required
        value={offeredOrEmpty(paymentMethods, form.paymentMethodId)}
        onChange={(e) => onChange({ paymentMethodId: e.target.value })}
        aria-label={t('transactions:form.paymentMethodAria')}
        sx={SELECT_MIN_WIDTH}
      >
        <MenuItem value="" disabled>
          {`${t('transactions:form.paymentMethodPlaceholder')} *`}
        </MenuItem>
        {paymentMethods?.map((p) => (
          <MenuItem key={p.id} value={p.id}>
            {translateSeedName('paymentMethods', p.name, t)}
          </MenuItem>
        ))}
      </Select>
      <Select
        size="small"
        displayEmpty
        required
        // A preset category (the Fuel page's "add fill-up") can arrive before the list has loaded;
        // showing it only once its option exists avoids MUI's out-of-range warning.
        value={selectedCategory ? form.categoryId : ''}
        onChange={(e) => handleCategoryChange(e.target.value)}
        aria-label={t('transactions:form.categoryAria')}
        sx={SELECT_MIN_WIDTH}
      >
        <MenuItem value="" disabled>
          {`${t('transactions:form.categoryPlaceholder')} *`}
        </MenuItem>
        {categoryOptions?.map((c) => (
          <MenuItem key={c.id} value={c.id}>
            {translateSeedName('categories', c.name, t)}
          </MenuItem>
        ))}
      </Select>
      {isFuelCategory && (
        <>
          <Select
            size="small"
            displayEmpty
            required
            value={form.vehicleId}
            onChange={(e) => onChange({ vehicleId: e.target.value })}
            aria-label={t('transactions:form.vehicleAria')}
            sx={SELECT_MIN_WIDTH}
          >
            <MenuItem value="" disabled>
              {`${t('transactions:form.vehiclePlaceholder')} *`}
            </MenuItem>
            {vehicles?.map((v) => (
              <MenuItem key={v.id} value={v.id}>
                {v.name}
              </MenuItem>
            ))}
          </Select>
          <Select
            size="small"
            displayEmpty
            required
            value={form.fuelType}
            onChange={(e) => onChange({ fuelType: e.target.value })}
            aria-label={t('transactions:form.fuelTypeAria')}
            sx={SELECT_MIN_WIDTH}
          >
            <MenuItem value="" disabled>
              {`${t('transactions:form.fuelTypePlaceholder')} *`}
            </MenuItem>
            {FUEL_TYPES.map((f) => (
              <MenuItem key={f} value={f}>
                {fuelTypeLabel(f, t)}
              </MenuItem>
            ))}
          </Select>
          <TextField
            label={t('transactions:form.litersLabel')}
            type="number"
            size="small"
            required
            value={form.liters}
            onChange={(e) => onChange({ liters: e.target.value })}
            slotProps={{ htmlInput: { step: '0.001', min: '0.001' } }}
          />
          <TextField
            label={t('transactions:form.pricePerLiterLabel')}
            type="number"
            size="small"
            required
            value={form.pricePerLiter}
            onChange={(e) => onChange({ pricePerLiter: e.target.value })}
            slotProps={{ htmlInput: { step: '0.001', min: '0.001' } }}
          />
          <TextField
            label={t('transactions:form.kmSinceLastFillLabel')}
            type="number"
            size="small"
            value={form.kmSinceLastFill}
            onChange={(e) => onChange({ kmSinceLastFill: e.target.value })}
            slotProps={{ htmlInput: { step: '0.1', min: '0.1' } }}
            helperText={t('transactions:form.kmSinceLastFillHelper')}
          />
          <TextField
            label={t('transactions:form.odometerLabel')}
            type="number"
            size="small"
            value={form.odometer}
            onChange={(e) => onChange({ odometer: e.target.value })}
            slotProps={{ htmlInput: { step: '0.1', min: '0.1' } }}
          />
        </>
      )}
      <NotesField
        key={entryNumber}
        collapsible
        label={t('transactions:form.additionalNotesLabel')}
        value={form.additionalNotes}
        onChange={(additionalNotes) => onChange({ additionalNotes })}
        sx={FORM_GRID_FULL_ROW}
      />
    </>
  )
}
