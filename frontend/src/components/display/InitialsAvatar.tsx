import { Stack, type SxProps, type Theme } from '@mui/material'
import type { Tone } from '../../theme'

interface InitialsAvatarProps {
  /** Initials or a symbol. */
  text: string
  tone: Tone
  /** Accessible name when the avatar carries information of its own; decorative without it. */
  'aria-label'?: string
  sx?: SxProps<Theme>
}

/** The tinted square that leads a row or card (F045). */
export function InitialsAvatar({ text, tone, 'aria-label': label, sx }: InitialsAvatarProps) {
  return (
    <Stack
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      sx={[
        (theme) => ({
          width: 36,
          height: 36,
          flexShrink: 0,
          borderRadius: '10px',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 12,
          fontWeight: 700,
          // Optional: a component rendered outside the app's ThemeProvider (tests) has no tones.
          bgcolor: theme.palette.tones?.[tone].background,
          color: theme.palette.tones?.[tone].text,
        }),
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {text}
    </Stack>
  )
}
