import { useTranslation } from 'react-i18next'
import { Box, IconButton } from '@mui/material'
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft'
import ChevronRightIcon from '@mui/icons-material/ChevronRight'
import { currentMonth, shiftMonth } from '../../utils/localDate'
import { MonthPicker } from './MonthPicker'

interface MonthNavigatorProps {
  /** The shown month, `YYYY-MM`. */
  value: string
  onChange: (month: string) => void
  /** The picker's label; defaults to the translated "Month". */
  label?: string
  /** Names of the arrow buttons; default to the translated "Previous month" / "Next month". */
  previousLabel?: string
  nextLabel?: string
  /** Stop at the current month (see {@link MonthPicker}): the next button is disabled there. */
  clampToCurrentMonth?: boolean
}

/**
 * `‹ month ›` (F037): previous and next buttons around the shared {@link MonthPicker}.
 * Unclamped by default: a future month is a valid place to look (recurring items, planned entries).
 */
export function MonthNavigator({
  value,
  onChange,
  label,
  previousLabel,
  nextLabel,
  clampToCurrentMonth = false,
}: MonthNavigatorProps) {
  const { t } = useTranslation()
  return (
    <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
      <IconButton
        size="small"
        aria-label={previousLabel ?? t('monthNavigator.previous')}
        onClick={() => onChange(shiftMonth(value, -1))}
      >
        <ChevronLeftIcon />
      </IconButton>
      <MonthPicker
        label={label ?? t('monthNavigator.label')}
        value={value}
        clampToCurrentMonth={clampToCurrentMonth}
        onChange={(month) => {
          // The picker emits '' while it is being cleared, half typed or invalid.
          if (month) onChange(month)
        }}
      />
      <IconButton
        size="small"
        aria-label={nextLabel ?? t('monthNavigator.next')}
        disabled={clampToCurrentMonth && value >= currentMonth()}
        onClick={() => onChange(shiftMonth(value, 1))}
      >
        <ChevronRightIcon />
      </IconButton>
    </Box>
  )
}
