import { useTranslation } from 'react-i18next'
import type { ReactNode } from 'react'
import { Box, CircularProgress, Stack } from '@mui/material'
import { barValue } from '../lib/goalFormat'

interface GoalRingProps {
  name: string
  progressPercent: number
  /** Short of the target amount: gold instead of the brand colour. */
  behind: boolean
  size: number
  thickness: number
  /** Written in the middle of the ring. */
  children?: ReactNode
}

/** A goal's progress as a ring, full from 100% on (F045 dashboard, F046 goal cards). */
export function GoalRing({
  name,
  progressPercent,
  behind,
  size,
  thickness,
  children,
}: GoalRingProps) {
  const { t } = useTranslation('goals')
  const ring = { size, thickness, variant: 'determinate' } as const
  return (
    <Box sx={{ position: 'relative', flexShrink: 0, width: size, height: size }}>
      <CircularProgress {...ring} value={100} aria-hidden="true" sx={{ color: 'divider' }} />
      <CircularProgress
        {...ring}
        value={barValue(progressPercent)}
        aria-label={t('progressAria', { name })}
        sx={(theme) => ({
          position: 'absolute',
          inset: 0,
          color: behind ? theme.palette.gold : theme.palette.primary.main,
          '& circle': { strokeLinecap: 'round' },
        })}
      />
      {children && (
        <Stack
          sx={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' }}
        >
          {children}
        </Stack>
      )}
    </Box>
  )
}
