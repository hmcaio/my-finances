import { useTranslation } from 'react-i18next'
import { TextField } from '@mui/material'

interface RecurringTemplateEditFieldsProps {
  amount: string
  dayOfMonth: string
  onAmountChange: (amount: string) => void
  onDayOfMonthChange: (dayOfMonth: string) => void
}

/** The amount and day-of-month inputs of the edit dialog; the parent supplies the `FormGrid`. */
export function RecurringTemplateEditFields({
  amount,
  dayOfMonth,
  onAmountChange,
  onDayOfMonthChange,
}: RecurringTemplateEditFieldsProps) {
  const { t } = useTranslation('recurringTemplates')
  return (
    <>
      <TextField
        size="small"
        type="number"
        required
        autoFocus
        label={t('amountLabel')}
        value={amount}
        onChange={(e) => onAmountChange(e.target.value)}
        slotProps={{ htmlInput: { step: '0.01', min: '0.01' } }}
      />
      <TextField
        size="small"
        type="number"
        required
        label={t('dayOfMonthLabel')}
        value={dayOfMonth}
        onChange={(e) => onDayOfMonthChange(e.target.value)}
        slotProps={{ htmlInput: { min: 1, max: 31 } }}
      />
    </>
  )
}
