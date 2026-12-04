import { useTranslation } from 'react-i18next'
import { Box, TextField, ToggleButton, ToggleButtonGroup } from '@mui/material'
import { currentMonth, monthRange } from '../../utils/localDate'
import type { Period } from '../../utils/period'
import { MonthNavigator } from './MonthNavigator'

interface PeriodControlProps {
  value: Period
  onChange: (patch: Partial<Period>) => void
  /** The month field's label, when the page already has another "Month". */
  monthLabel?: string
}

/**
 * A Month/Range toggle with the `‹ month ›` navigator or from/to dates (F037). Switching to Range
 * starts from the shown month; switching back opens the month of `from`.
 */
export function PeriodControl({ value, onChange, monthLabel }: PeriodControlProps) {
  const { t } = useTranslation()

  function changeScope(scope: Period['scope'] | null) {
    if (!scope || scope === value.scope) return
    if (scope === 'range') {
      onChange({ scope, ...monthRange(value.month) })
    } else {
      onChange({ scope, month: value.from ? value.from.slice(0, 7) : currentMonth() })
    }
  }

  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, alignItems: 'center', mb: 2 }}>
      <ToggleButtonGroup
        exclusive
        size="small"
        value={value.scope}
        onChange={(_, scope: Period['scope'] | null) => changeScope(scope)}
        aria-label={t('period.scopeAria')}
      >
        <ToggleButton value="month">{t('period.month')}</ToggleButton>
        <ToggleButton value="range">{t('period.range')}</ToggleButton>
      </ToggleButtonGroup>
      {value.scope === 'month' ? (
        <MonthNavigator
          value={value.month}
          label={monthLabel}
          onChange={(month) => onChange({ month })}
        />
      ) : (
        <>
          <TextField
            label={t('period.fromLabel')}
            type="date"
            size="small"
            value={value.from}
            onChange={(e) => onChange({ from: e.target.value })}
            slotProps={{ inputLabel: { shrink: true } }}
          />
          <TextField
            label={t('period.toLabel')}
            type="date"
            size="small"
            value={value.to}
            onChange={(e) => onChange({ to: e.target.value })}
            slotProps={{ inputLabel: { shrink: true } }}
          />
        </>
      )}
    </Box>
  )
}
