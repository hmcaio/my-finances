import type { Theme } from '@mui/material'
import type { Tone } from '../../theme'

/** A chip tinted with one of the theme's tones (F046). */
export function toneSx(tone: Tone) {
  return (theme: Theme) => ({
    fontWeight: 600,
    // Optional: a component rendered outside the app's ThemeProvider (tests) has no tones.
    bgcolor: theme.palette.tones?.[tone].background,
    color: theme.palette.tones?.[tone].text,
  })
}
