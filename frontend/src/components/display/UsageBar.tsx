import { LinearProgress, type SxProps, type Theme } from '@mui/material'

interface UsageBarProps {
  /** How full the bar is, 0 to 1 (more is drawn full). Geometry only (ADR 0038). */
  ratio: number
  color?: 'primary' | 'error'
  height?: number
  'aria-label': string
  sx?: SxProps<Theme>
}

/** The rounded bar behind a share or a cap's usage (F045). */
export function UsageBar({
  ratio,
  color = 'primary',
  height = 8,
  'aria-label': ariaLabel,
  sx,
}: UsageBarProps) {
  return (
    <LinearProgress
      variant="determinate"
      value={Math.min(100, Math.max(0, ratio * 100))}
      color={color}
      aria-label={ariaLabel}
      sx={[
        {
          height,
          borderRadius: 99,
          bgcolor: 'raised',
          '& .MuiLinearProgress-bar': { borderRadius: 99 },
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    />
  )
}
