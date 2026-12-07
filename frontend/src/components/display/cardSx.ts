import { HEADING_FONT } from '../../theme'

/** The `h2` of a card (F045 pages). */
export const CARD_TITLE_SX = { fontFamily: HEADING_FONT, fontSize: 17, fontWeight: 700 } as const

/** A button that is not the page's main action: neutral, on the card surface. */
export const NEUTRAL_BUTTON = {
  variant: 'outlined',
  color: 'inherit',
  sx: { borderColor: 'divider', bgcolor: 'background.paper' },
} as const
