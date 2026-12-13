import type { ReactNode } from 'react'
import { Box, Stack, Typography } from '@mui/material'
import { WRAP_ANYWHERE } from '../../../components/layout/layoutSx'
import { PendingOccurrenceActions } from './PendingOccurrenceActions'

interface PendingOccurrenceRowProps {
  /** The date block or the avatar at the start of the row. */
  leading: ReactNode
  title: string
  meta: string
  amount: string
  amountColor: 'primary.main' | 'error.main'
  onConfirm: () => void
  onDismiss: () => void
}

/** One waiting occurrence with its Dismiss and Confirm, which take a line of their own on a phone. */
export function PendingOccurrenceRow({
  leading,
  title,
  meta,
  amount,
  amountColor,
  onConfirm,
  onDismiss,
}: PendingOccurrenceRowProps) {
  return (
    <Stack
      component="li"
      direction="row"
      sx={{
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 1.5,
        py: 1.5,
        borderTop: 1,
        borderColor: 'divider',
        '&:first-of-type': { borderTop: 0 },
      }}
    >
      {leading}
      <Box sx={{ flex: '1 1 120px', minWidth: 0 }}>
        <Typography variant="body2" sx={{ fontWeight: 600, ...WRAP_ANYWHERE }}>
          {title}
        </Typography>
        <Typography variant="caption" sx={{ color: 'text.secondary', ...WRAP_ANYWHERE }}>
          {meta}
        </Typography>
      </Box>
      <Typography variant="body2" sx={{ fontWeight: 700, color: amountColor }}>
        {amount}
      </Typography>
      <PendingOccurrenceActions
        onConfirm={onConfirm}
        onDismiss={onDismiss}
        sx={{ flexBasis: { xs: '100%', sm: 'auto' } }}
      />
    </Stack>
  )
}
