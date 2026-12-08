import { HEADING_FONT } from '../../theme'

/** The `h2` of a card (F045 pages). */
export const CARD_TITLE_SX = { fontFamily: HEADING_FONT, fontSize: 17, fontWeight: 700 } as const

/** A button that is not the page's main action: neutral, on the card surface. */
export const NEUTRAL_BUTTON = {
  variant: 'outlined',
  color: 'inherit',
  sx: { borderColor: 'divider', bgcolor: 'background.paper' },
} as const

/** A segmented control: the options in one raised track, the chosen one lifted out of it. */
export const SEGMENTED_SX = {
  bgcolor: 'raised',
  p: 0.5,
  borderRadius: '10px',
  '& .MuiToggleButton-root': {
    border: 0,
    borderRadius: '8px !important',
    px: 1.5,
    py: 0.25,
    fontSize: 13,
    textTransform: 'none',
    fontWeight: 600,
    color: 'text.secondary',
  },
  '& .MuiToggleButton-root.Mui-selected, & .MuiToggleButton-root.Mui-selected:hover': {
    bgcolor: 'background.paper',
    color: 'text.primary',
  },
} as const

/** MUI `Tabs` in the look of `SEGMENTED_SX`, for a choice that is a real tab list. */
export const SEGMENTED_TABS_SX = {
  bgcolor: 'raised',
  p: 0.5,
  borderRadius: '10px',
  minHeight: 0,
  maxWidth: '100%',
  '& .MuiTabs-indicator': { display: 'none' },
  '& .MuiTab-root': {
    minHeight: 0,
    minWidth: 0,
    borderRadius: '8px',
    px: 1.5,
    py: 0.5,
    fontSize: 13,
    textTransform: 'none',
    fontWeight: 600,
    color: 'text.secondary',
  },
  '& .MuiTab-root.Mui-selected': { bgcolor: 'background.paper', color: 'text.primary' },
} as const
