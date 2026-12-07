import { HEADING_FONT } from '../../theme'
import { FORM_GRID_FULL_ROW } from '../layout/layoutSx'

/** The entry's amount, first and large on its own row (F045). */
export const BIG_AMOUNT_SX = {
  ...FORM_GRID_FULL_ROW,
  '& input': {
    fontFamily: HEADING_FONT,
    fontSize: 30,
    fontWeight: 800,
    // No spinner beside a figure this size; the arrow keys still step it.
    MozAppearance: 'textfield',
    '&::-webkit-inner-spin-button, &::-webkit-outer-spin-button': { appearance: 'none' },
  },
} as const
