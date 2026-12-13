/** The action bar of a form dialog (F049): ruled off; equal-width buttons on a phone. */
export const DIALOG_ACTIONS_SX = {
  flexShrink: 0,
  gap: 1.25,
  px: { xs: 2, sm: 3 },
  py: { xs: 1.5, sm: 1.75 },
  borderTop: 1,
  borderColor: 'divider',
  '& > button': { flex: { xs: 1, sm: 'none' } },
} as const
