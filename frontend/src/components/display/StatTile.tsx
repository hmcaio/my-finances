import type { ReactNode } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import { Paper, Stack, Typography, type SxProps, type Theme } from '@mui/material'
import { WRAP_ANYWHERE } from '../layout/layoutSx'
import { FIGURE_SX, OVERLINE_SX } from './figureSx'

/** A page's one headline tile: the brand's own gradient in both colour modes. */
const HERO_SX = {
  background: 'linear-gradient(135deg, #0F766E, #115E59)',
  borderColor: 'transparent',
  color: '#FFFFFF',
  '--tile-muted': '#CCFBF1',
} as const

interface StatTileProps {
  label: string
  value: string
  valueColor?: 'primary.main' | 'error.main'
  note?: ReactNode
  /** Makes the whole tile a link. */
  to?: string
  hero?: boolean
  sx?: SxProps<Theme>
}

/** A labelled headline figure with an optional note under it (F045, shared by F046's pages). */
export function StatTile({ label, value, valueColor, note, to, hero, sx }: StatTileProps) {
  // The hero tile overrides the muted colour for its own children.
  const mutedSx = (theme: Theme) => ({
    color: `var(--tile-muted, ${theme.palette.text.secondary})`,
  })
  return (
    <Paper
      variant="outlined"
      {...(to ? { component: RouterLink, to } : { role: 'group', 'aria-label': label })}
      sx={[
        {
          px: 2.25,
          py: 2,
          minWidth: 0,
          textDecoration: 'none',
          color: 'text.primary',
          ...(to && { '&:hover': { borderColor: 'primary.main' } }),
        },
        hero ? HERO_SX : {},
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      <Stack component="span" sx={{ gap: 0.5 }}>
        <Typography component="span" sx={[OVERLINE_SX, mutedSx]}>
          {label}
        </Typography>
        <Typography
          component="span"
          sx={{ ...FIGURE_SX, fontSize: 24, color: valueColor, ...WRAP_ANYWHERE }}
        >
          {value}
        </Typography>
        {note && (
          <Typography variant="caption" sx={mutedSx}>
            {note}
          </Typography>
        )}
      </Stack>
    </Paper>
  )
}
