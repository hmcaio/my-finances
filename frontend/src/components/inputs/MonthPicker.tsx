import { DatePicker } from '@mui/x-date-pickers/DatePicker'
import { endOfMonth, isValid, startOfMonth } from 'date-fns'
import { useDraftDate } from './useDraftDate'

interface MonthPickerProps {
  label: string
  /** `YYYY-MM`, or `''` for no month. */
  value: string
  /** `''` while the field is empty, half typed or holds a month it rejects. */
  onChange: (value: string) => void
  /**
   * Clamp selection so it never exceeds the current month (F026's FII page: there's no "future"
   * trade/snapshot data to show). Omit for a month that may legitimately be in the future, e.g.
   * an allocation plan's "effective from" or a budget report month.
   */
  clampToCurrentMonth?: boolean
  size?: 'small' | 'medium'
  /** Adds a clear button, for a field whose empty value means something. */
  clearable?: boolean
}

/** A month field (`YYYY-MM`) on the picker's year and month views, shared by every month view. */
export function MonthPicker({
  label,
  value,
  onChange,
  clampToCurrentMonth = false,
  size = 'small',
  clearable = false,
}: MonthPickerProps) {
  const { draft, edit, reset } = useDraftDate(value, 'yyyy-MM')
  const latest = clampToCurrentMonth ? endOfMonth(new Date()) : undefined
  return (
    <DatePicker
      label={label}
      views={['year', 'month']}
      openTo="month"
      format="LLLL yyyy"
      maxDate={latest}
      value={draft}
      onChange={(next) => {
        const future = latest && next && isValid(next) && next > latest
        onChange(edit(future ? startOfMonth(new Date()) : next))
      }}
      // Wide enough for the longest month name, so stepping months never moves the arrows.
      sx={{ width: '14rem', maxWidth: '100%' }}
      slotProps={{ field: { clearable }, textField: { size, onBlur: reset } }}
    />
  )
}
