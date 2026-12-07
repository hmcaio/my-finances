/** Styles the sidebar, rail, tab bar and More sheet share (F044). */

export const CURRENT_ITEM_SX = {
  '&[aria-current="page"], &[aria-current="page"]:hover': {
    bgcolor: 'navSelected.background',
    color: 'navSelected.text',
    fontWeight: 600,
  },
} as const

/** `ButtonBase` and its kin draw no focus indicator of their own that survives a dark surface. */
export const FOCUS_RING_SX = {
  '&.Mui-focusVisible': {
    outline: '2px solid',
    outlineColor: 'primary.main',
    outlineOffset: '-2px',
  },
} as const
