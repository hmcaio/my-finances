import type { ReactNode } from 'react'
import { Button } from '@mui/material'

interface FilterChipButtonProps {
  selected: boolean
  onClick: () => void
  children: ReactNode
}

/** A pill that is one choice of a row of filters, saying with `aria-pressed` whether it is on
 * (F045 ledger types, F046 vehicles). Put the row in a named `role="group"`. */
export function FilterChipButton({ selected, onClick, children }: FilterChipButtonProps) {
  return (
    <Button
      variant="outlined"
      color={selected ? 'primary' : 'inherit'}
      aria-pressed={selected}
      onClick={onClick}
      sx={{
        borderRadius: 999,
        height: 34,
        minWidth: 0,
        px: 1.75,
        fontWeight: selected ? 600 : 500,
        bgcolor: selected ? 'brandSoft' : 'background.paper',
        borderColor: selected ? 'primary.main' : 'divider',
      }}
    >
      {children}
    </Button>
  )
}
