import { useId } from 'react'
import { Box, ButtonBase, Stack } from '@mui/material'
import CheckBoxIcon from '@mui/icons-material/CheckBox'
import CheckBoxOutlineBlankIcon from '@mui/icons-material/CheckBoxOutlineBlank'
import { CARD_TITLE_SX } from '../../../components/display/cardSx'
import { WRAP_ANYWHERE } from '../../../components/layout/layoutSx'

interface ReportCardProps {
  name: string
  description: string
  /** "CSV" or "CSV · PDF". */
  formats: string
  selected: boolean
  onToggle: () => void
}

/**
 * One report as a card that is a toggle button (F046): named by the report, described by what it
 * holds and its formats, `aria-pressed` while picked.
 */
export function ReportCard({ name, description, formats, selected, onToggle }: ReportCardProps) {
  const id = useId()
  const [nameId, descriptionId, formatsId] = [`${id}-name`, `${id}-text`, `${id}-formats`]
  const Tick = selected ? CheckBoxIcon : CheckBoxOutlineBlankIcon
  return (
    <ButtonBase
      aria-pressed={selected}
      aria-labelledby={nameId}
      aria-describedby={`${descriptionId} ${formatsId}`}
      onClick={onToggle}
      focusRipple
      sx={{
        // ButtonBase is already a flex box; its one child fills it from the top.
        alignItems: 'stretch',
        textAlign: 'left',
        minWidth: 0,
        p: 2,
        borderRadius: '16px',
        border: 1,
        borderColor: selected ? 'primary.main' : 'divider',
        // A second ring inside the border, so picking a card does not move its content.
        boxShadow: (theme) => (selected ? `inset 0 0 0 1px ${theme.palette.primary.main}` : 'none'),
        bgcolor: selected ? 'brandSoft' : 'background.paper',
        '&.Mui-focusVisible': { outline: 2, outlineStyle: 'solid', outlineColor: 'primary.main' },
      }}
    >
      <Stack component="span" sx={{ gap: 1, width: '100%', minWidth: 0 }}>
        <Stack component="span" direction="row" sx={{ gap: 1, alignItems: 'flex-start' }}>
          <Box
            component="span"
            id={nameId}
            sx={{ ...CARD_TITLE_SX, ...WRAP_ANYWHERE, fontSize: 15, flexGrow: 1 }}
          >
            {name}
          </Box>
          <Tick
            fontSize="small"
            aria-hidden="true"
            sx={{ color: selected ? 'primary.main' : 'text.secondary' }}
          />
        </Stack>
        <Box
          component="span"
          id={descriptionId}
          sx={{ typography: 'caption', color: 'text.secondary' }}
        >
          {description}
        </Box>
        <Box
          component="span"
          id={formatsId}
          sx={{ typography: 'caption', color: 'text.secondary' }}
        >
          {formats}
        </Box>
      </Stack>
    </ButtonBase>
  )
}
