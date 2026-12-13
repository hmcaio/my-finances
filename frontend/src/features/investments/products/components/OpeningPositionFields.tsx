import { useTranslation } from 'react-i18next'
import { TextField } from '@mui/material'
import type { OpeningPositionDraft } from '../lib/openingPositionDraft'
import { DateField } from '../../../../components/inputs/DateField'

interface OpeningPositionFieldsProps {
  draft: OpeningPositionDraft
  onChange: (draft: OpeningPositionDraft) => void
  /** Save needs the as-of date, cotas and average price: mark them. */
  required?: boolean
  /** Focus cotas, the first field to fill (the as-of date is pre-filled). */
  autoFocusQuantity?: boolean
  /** Hide the current value (kept out of an edit that only changes the position's own fields). */
  showCurrentValue?: boolean
}

/**
 * The four inputs of an opening position (F038): as-of date, cotas, average price and the
 * optional current value. Rendered inside a `FormGrid` by both the create-product form's
 * "Opening position" section and the detail page's `OpeningPositionDialog`, so they share labels
 * and number-input behaviour. Quantity and price accept up to 8 decimals (the backend's scale).
 */
export function OpeningPositionFields({
  draft,
  onChange,
  required = false,
  autoFocusQuantity = false,
  showCurrentValue = true,
}: OpeningPositionFieldsProps) {
  const { t } = useTranslation('investmentProducts')
  const set = (field: keyof OpeningPositionDraft) => (value: string) =>
    onChange({ ...draft, [field]: value })

  return (
    <>
      <DateField
        label={t('form.openingAsOfLabel')}
        size="small"
        value={draft.asOfDate}
        onChange={set('asOfDate')}
        required={required}
      />
      <TextField
        label={t('form.openingQuantityLabel')}
        type="number"
        size="small"
        value={draft.quantity}
        onChange={(e) => set('quantity')(e.target.value)}
        required={required}
        autoFocus={autoFocusQuantity}
        slotProps={{ htmlInput: { step: 'any', min: 0 } }}
      />
      <TextField
        label={t('form.openingUnitPriceLabel')}
        type="number"
        size="small"
        value={draft.unitPrice}
        onChange={(e) => set('unitPrice')(e.target.value)}
        required={required}
        slotProps={{ htmlInput: { step: 'any', min: 0 } }}
      />
      {showCurrentValue && (
        <TextField
          label={t('form.openingCurrentValueLabel')}
          type="number"
          size="small"
          value={draft.currentValue}
          onChange={(e) => set('currentValue')(e.target.value)}
          helperText={t('openingPosition.currentValueHelper')}
          slotProps={{ htmlInput: { step: '0.01', min: 0 } }}
        />
      )}
    </>
  )
}
