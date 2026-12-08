import type { Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { MenuItem, Select, TextField } from '@mui/material'
import type { Account } from '../../../api/accounts/accounts'
import type { FormState } from '../lib/transferFormState'
import { SELECT_MIN_WIDTH } from '../../../components/layout/layoutSx'
import { offeredOrEmpty } from '../../../utils/selectValue'
import { BIG_AMOUNT_SX } from '../../../components/inputs/amountSx'

interface PlainTransferFieldsProps {
  form: FormState
  patch: (changes: Partial<FormState>) => void
  /** Open, non-INVESTMENT accounts: a plain transfer never touches an INVESTMENT account. */
  cashOptions: Account[]
}

interface PlainAmountFieldProps {
  form: FormState
  patch: (changes: Partial<FormState>) => void
  inputRef?: Ref<HTMLInputElement>
  autoFocus?: boolean
}

/** A plain transfer's amount: the first field, as on a transaction (F045). */
export function PlainAmountField({ form, patch, inputRef, autoFocus }: PlainAmountFieldProps) {
  const { t } = useTranslation(['transfers'])
  return (
    <TextField
      label={t('transfers:form.amountLabel')}
      type="number"
      required
      autoFocus={autoFocus}
      inputRef={inputRef}
      value={form.amount}
      onChange={(e) => patch({ amount: e.target.value })}
      slotProps={{ htmlInput: { step: '0.01', min: '0.01' } }}
      sx={BIG_AMOUNT_SX}
    />
  )
}

/** A plain transfer's From/To account pickers. */
export function PlainTransferFields({ form, patch, cashOptions }: PlainTransferFieldsProps) {
  const { t } = useTranslation(['transfers'])
  const toOptions = cashOptions.filter((a) => a.id !== form.fromAccountId)
  return (
    <>
      <Select
        size="small"
        displayEmpty
        required
        value={offeredOrEmpty(cashOptions, form.fromAccountId)}
        onChange={(e) => patch({ fromAccountId: e.target.value })}
        aria-label={t('transfers:form.fromAccountLabel')}
        sx={SELECT_MIN_WIDTH}
      >
        <MenuItem value="" disabled>
          {`${t('transfers:form.fromAccountLabel')} *`}
        </MenuItem>
        {cashOptions.map((a) => (
          <MenuItem key={a.id} value={a.id}>
            {a.name}
          </MenuItem>
        ))}
      </Select>
      <Select
        size="small"
        displayEmpty
        required
        value={offeredOrEmpty(toOptions, form.toAccountId)}
        onChange={(e) => patch({ toAccountId: e.target.value })}
        aria-label={t('transfers:form.toAccountLabel')}
        sx={SELECT_MIN_WIDTH}
      >
        <MenuItem value="" disabled>
          {`${t('transfers:form.toAccountLabel')} *`}
        </MenuItem>
        {toOptions.map((a) => (
          <MenuItem key={a.id} value={a.id}>
            {a.name}
          </MenuItem>
        ))}
      </Select>
    </>
  )
}
