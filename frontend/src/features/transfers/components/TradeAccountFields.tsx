import { useTranslation } from 'react-i18next'
import { MenuItem, TextField } from '@mui/material'
import type { Account } from '../../../api/accounts/accounts'
import type { FormState } from '../lib/transferFormState'
import { SELECT_MIN_WIDTH } from '../../../components/layout/layoutSx'
import { offeredOrEmpty } from '../../../utils/selectValue'

interface TradeAccountFieldsProps {
  form: FormState
  patch: (changes: Partial<FormState>) => void
  /** Open, non-INVESTMENT accounts. */
  cashOptions: Account[]
  /** Open INVESTMENT accounts. */
  investmentAccounts: Account[]
  /** Changing the investment account also drops every line's product pick. */
  onInvestmentAccountChange: (id: string) => void
  /** Focuses the cash account, the first field, when it mounts. */
  autoFocus?: boolean
}

/** A trade confirmation's cash and INVESTMENT account pickers. */
export function TradeAccountFields({
  form,
  patch,
  cashOptions,
  investmentAccounts,
  onInvestmentAccountChange,
  autoFocus,
}: TradeAccountFieldsProps) {
  const { t } = useTranslation(['transfers'])
  const cashChoices = cashOptions.filter((a) => a.id !== form.investmentAccountId)
  const investmentChoices = investmentAccounts.filter((a) => a.id !== form.cashAccountId)
  return (
    <>
      <TextField
        select
        size="small"
        required
        autoFocus={autoFocus}
        label={t('transfers:form.cashAccountLabel')}
        value={offeredOrEmpty(cashChoices, form.cashAccountId)}
        onChange={(e) => patch({ cashAccountId: e.target.value })}
        sx={SELECT_MIN_WIDTH}
      >
        {cashChoices.map((a) => (
          <MenuItem key={a.id} value={a.id}>
            {a.name}
          </MenuItem>
        ))}
      </TextField>
      <TextField
        select
        size="small"
        required
        label={t('transfers:form.investmentAccountLabel')}
        value={offeredOrEmpty(investmentChoices, form.investmentAccountId)}
        onChange={(e) => onInvestmentAccountChange(e.target.value)}
        sx={SELECT_MIN_WIDTH}
      >
        {investmentChoices.map((a) => (
          <MenuItem key={a.id} value={a.id}>
            {a.name}
          </MenuItem>
        ))}
      </TextField>
    </>
  )
}

/** The one taxes figure shared by every line of a trade confirmation. */
export function TradeTaxesField({ form, patch }: Pick<TradeAccountFieldsProps, 'form' | 'patch'>) {
  const { t } = useTranslation(['transfers'])
  return (
    <TextField
      label={t('transfers:form.taxesLabel')}
      type="number"
      size="small"
      value={form.taxes}
      onChange={(e) => patch({ taxes: e.target.value })}
      slotProps={{ htmlInput: { step: '0.01', min: '0' } }}
    />
  )
}
