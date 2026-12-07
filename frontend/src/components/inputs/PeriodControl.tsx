import { useTranslation } from 'react-i18next'
import { Stack, ToggleButton, ToggleButtonGroup, type SxProps, type Theme } from '@mui/material'
import { currentMonth, monthRange } from '../../utils/localDate'
import type { Period } from '../../utils/period'
import { MonthNavigator } from './MonthNavigator'
import { DateField } from './DateField'

interface PeriodControlProps {
  value: Period
  onChange: (patch: Partial<Period>) => void
  /** The month field's label, when the page already has another "Month". */
  monthLabel?: string
  /** Names of the month arrows, when the page already has another pair. */
  previousMonthLabel?: string
  nextMonthLabel?: string
  /** Per-site additions, merged after the base row. */
  sx?: SxProps<Theme>
}

/**
 * A Month/Range toggle with the `‹ month ›` navigator or from/to dates (F037). Switching to Range
 * starts from the shown month; switching back opens the month of `from`.
 */
export function PeriodControl({
  value,
  onChange,
  monthLabel,
  previousMonthLabel,
  nextMonthLabel,
  sx,
}: PeriodControlProps) {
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
    <Stack
      direction="row"
      sx={[
        { flexWrap: 'wrap', gap: 2, alignItems: 'center', mb: 2 },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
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
          previousLabel={previousMonthLabel}
          nextLabel={nextMonthLabel}
          onChange={(month) => onChange({ month })}
        />
      ) : (
        <>
          <DateField
            label={t('period.fromLabel')}
            size="small"
            clearable
            value={value.from}
            onChange={(from) => onChange({ from })}
          />
          <DateField
            label={t('period.toLabel')}
            size="small"
            clearable
            value={value.to}
            onChange={(to) => onChange({ to })}
          />
        </>
      )}
    </Stack>
  )
}
