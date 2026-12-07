import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ListItemIcon, ListItemText, MenuItem, Select } from '@mui/material'
import CheckBoxIcon from '@mui/icons-material/CheckBox'
import CheckBoxOutlineBlankIcon from '@mui/icons-material/CheckBoxOutlineBlank'
import { SELECT_MIN_WIDTH } from '../layout/layoutSx'

const PILL_SX = {
  borderRadius: 999,
  minHeight: 34,
  maxWidth: '100%',
  bgcolor: 'background.paper',
  '& .MuiOutlinedInput-notchedOutline': { borderColor: 'divider' },
  '& .MuiSelect-select': { fontWeight: 500, py: 0.75, pl: 1.75 },
} as const

/** The value of the "All" item, which stands for an empty selection. */
const ALL = ''

interface MultiSelectFilterProps {
  /** `undefined` while the list is loading. */
  options: { value: string; label: string }[] | undefined
  /** The chosen option values; empty means no filter. */
  value: string[]
  onChange: (value: string[]) => void
  'aria-label': string
  /** The "All" item, and what the closed field shows with nothing chosen. */
  allLabel: string
  /** What the closed field shows for two or more choices ("3 accounts"). */
  countLabel: (count: number) => string
  disabled?: boolean
  /** Draws the closed field as a pill button reading "Name: choice" (the Ledger's filter row). */
  buttonName?: string
}

/**
 * A filter `Select` taking several values. Its "All" item is checked while nothing is chosen, and
 * picking it clears the choice. A value with no option is not shown.
 */
export function MultiSelectFilter({
  options,
  value,
  onChange,
  'aria-label': ariaLabel,
  allLabel,
  countLabel,
  disabled,
  buttonName,
}: MultiSelectFilterProps) {
  const { t } = useTranslation()
  // A URL-backed `value` lags the click (React Router navigates in a transition): hold the pick till then.
  const [picked, setPicked] = useState({ over: value, ids: value })
  const chosen = picked.over === value ? picked.ids : value
  const selected = chosen.filter((v) => options?.some((o) => o.value === v))
  const shown = selected.length > 0 ? selected : [ALL]

  function choice() {
    if (selected.length === 0) return buttonName ? t('filterBar.all') : allLabel
    if (selected.length === 1) return options?.find((o) => o.value === selected[0])?.label ?? ''
    return countLabel(selected.length)
  }

  const summary = () => (buttonName ? `${buttonName}: ${choice()}` : choice())

  function item(itemValue: string, label: string) {
    const checked = shown.includes(itemValue)
    return (
      <MenuItem key={itemValue} value={itemValue}>
        <ListItemIcon>
          {checked ? <CheckBoxIcon color="primary" /> : <CheckBoxOutlineBlankIcon />}
        </ListItemIcon>
        <ListItemText>{label}</ListItemText>
      </MenuItem>
    )
  }

  return (
    <Select<string[]>
      multiple
      size="small"
      disabled={disabled}
      value={shown}
      onChange={(e) => {
        const next = e.target.value as string[]
        const pickedAll = selected.length > 0 && next.includes(ALL)
        const ids = pickedAll ? [] : next.filter((v) => v !== ALL)
        setPicked({ over: value, ids })
        onChange(ids)
      }}
      renderValue={summary}
      aria-label={ariaLabel}
      sx={buttonName ? PILL_SX : SELECT_MIN_WIDTH}
    >
      {item(ALL, allLabel)}
      {options?.map((o) => item(o.value, o.label))}
    </Select>
  )
}
