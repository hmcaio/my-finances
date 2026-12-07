import { HEADING_FONT } from '../../theme'

/** The small capitals over a headline figure (F045 tiles and summary cards). */
export const OVERLINE_SX = {
  fontSize: 11,
  fontWeight: 600,
  letterSpacing: '0.06em',
  textTransform: 'uppercase',
  color: 'text.secondary',
} as const

/** A headline figure. */
export const FIGURE_SX = {
  fontFamily: HEADING_FONT,
  fontSize: 22,
  fontWeight: 800,
  letterSpacing: '-0.01em',
} as const
