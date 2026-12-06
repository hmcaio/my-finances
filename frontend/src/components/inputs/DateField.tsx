import type { ReactNode } from 'react'
import type { SxProps, Theme } from '@mui/material'
import { DatePicker } from '@mui/x-date-pickers/DatePicker'
import { useDraftDate } from './useDraftDate'

interface DateFieldProps {
  label?: string
  /** Names a field that has no visible `label`. */
  'aria-label'?: string
  /** `YYYY-MM-DD`, or `''` for no date. */
  value: string
  /** `''` while the field is empty, half typed or holds a date it rejects. */
  onChange: (value: string) => void
  size?: 'small' | 'medium'
  required?: boolean
  /** Adds a clear button, for a field whose empty value means something. */
  clearable?: boolean
  /** Forces the error state; the field marks its own invalid dates without it. */
  error?: boolean
  helperText?: ReactNode
  sx?: SxProps<Theme>
}

/** The app's date field: a MUI X picker in the app language that speaks `YYYY-MM-DD` strings. */
export function DateField({
  label,
  'aria-label': ariaLabel,
  value,
  onChange,
  size = 'medium',
  required,
  clearable = false,
  error,
  helperText,
  sx,
}: DateFieldProps) {
  const { draft, edit, reset } = useDraftDate(value, 'yyyy-MM-dd')
  return (
    <DatePicker
      label={label}
      value={draft}
      onChange={(next) => onChange(edit(next))}
      sx={sx}
      slotProps={{
        field: { clearable },
        textField: {
          size,
          required,
          helperText,
          // `false` would hide the field's own invalid state.
          error: error || undefined,
          onBlur: reset,
          slotProps: {
            input: {
              'aria-label': ariaLabel,
              // MUI X marks only its hidden input; a screen reader lands on the date parts.
              slotProps: { sectionContent: { 'aria-required': required } },
            },
          },
        },
      }}
    />
  )
}
