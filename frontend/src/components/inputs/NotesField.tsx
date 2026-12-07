import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, Button, TextField, type SxProps, type Theme } from '@mui/material'
import AddIcon from '@mui/icons-material/Add'

interface NotesFieldProps {
  label: string
  value: string
  onChange: (value: string) => void
  /** Hides the field behind "+ Add notes" while there is no text to show (F045). */
  collapsible?: boolean
  sx?: SxProps<Theme>
}

/** An entry's optional notes. Whether it starts open is decided on mount: remount to reset it. */
export function NotesField({ label, value, onChange, collapsible, sx }: NotesFieldProps) {
  const { t } = useTranslation('common')
  const [startsOpen] = useState(() => !collapsible || value !== '')
  const [asked, setAsked] = useState(false)

  if (!startsOpen && !asked) {
    return (
      <Box sx={sx}>
        <Button startIcon={<AddIcon />} onClick={() => setAsked(true)}>
          {t('form.addNotes')}
        </Button>
      </Box>
    )
  }
  return (
    <TextField
      label={label}
      size="small"
      autoFocus={asked}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      slotProps={{ htmlInput: { maxLength: 500 } }}
      sx={sx}
    />
  )
}
