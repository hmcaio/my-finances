import { useTranslation } from 'react-i18next'
import { TextField } from '@mui/material'

interface BudgetCapFieldProps {
  value: string
  onChange: (cap: string) => void
  autoFocus?: boolean
}

/** The monthly-cap input of the edit dialog, which serves both "Edit cap" and "Resume budget". */
export function BudgetCapField({ value, onChange, autoFocus }: BudgetCapFieldProps) {
  const { t } = useTranslation('budgets')
  return (
    <TextField
      size="small"
      type="number"
      required
      label={t('monthlyCapLabel')}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      slotProps={{ htmlInput: { step: '0.01', min: '0.01' } }}
      autoFocus={autoFocus}
    />
  )
}
