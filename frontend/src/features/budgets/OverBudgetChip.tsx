import { useTranslation } from 'react-i18next'
import { Chip } from '@mui/material'

/** Says "over budget" in words, so the rust bar is not the only sign (F045). */
export function OverBudgetChip() {
  const { t } = useTranslation('budgets')
  return (
    <Chip
      size="small"
      label={t('overBudget')}
      sx={(theme) => ({
        bgcolor: theme.palette.tones?.rust.background,
        color: theme.palette.tones?.rust.text,
        fontWeight: 600,
      })}
    />
  )
}
