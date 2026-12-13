import { useTranslation } from 'react-i18next'
import { MenuItem, Select, TextField } from '@mui/material'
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
}

/** A trade confirmation's cash and INVESTMENT account pickers. */
export function TradeAccountFields({
  form,
  patch,
  cashOptions,
  investmentAccounts,
  onInvestmentAccountChange,
}: TradeAccountFieldsProps) {
  const { t } = useTranslation(['transfers'])
  const cashChoices = cashOptions.filter((a) => a.id !== form.investmentAccountId)
  const investmentChoices = investmentAccounts.filter((a) => a.id !== form.cashAccountId)
  return (
    <>
      <Select
        size="small"
        displayEmpty
        required
        value={offeredOrEmpty(cashChoices, form.cashAccountId)}
        onChange={(e) => patch({ cashAccountId: e.target.value })}
        aria-label={t('transfers:form.cashAccountLabel')}
        sx={SELECT_MIN_WIDTH}
      >
        <MenuItem value="" disabled>
          {`${t('transfers:form.cashAccountLabel')} *`}
        </MenuItem>
        {cashChoices.map((a) => (
          <MenuItem key={a.id} value={a.id}>
            {a.name}
          </MenuItem>
        ))}
      </Select>
      <Select
        size="small"
        displayEmpty
        required
        value={offeredOrEmpty(investmentChoices, form.investmentAccountId)}
        onChange={(e) => onInvestmentAccountChange(e.target.value)}
        aria-label={t('transfers:form.investmentAccountLabel')}
        sx={SELECT_MIN_WIDTH}
      >
        <MenuItem value="" disabled>
          {`${t('transfers:form.investmentAccountLabel')} *`}
        </MenuItem>
        {investmentChoices.map((a) => (
          <MenuItem key={a.id} value={a.id}>
            {a.name}
          </MenuItem>
        ))}
      </Select>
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
