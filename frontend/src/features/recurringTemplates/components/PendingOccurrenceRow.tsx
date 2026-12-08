import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, Button, Stack, Typography } from '@mui/material'
import { NEUTRAL_BUTTON } from '../../../components/display/cardSx'
import { WRAP_ANYWHERE } from '../../../components/layout/layoutSx'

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
  const { t } = useTranslation('recurringTemplates')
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
      <Stack
        direction="row"
        sx={{ justifyContent: 'flex-end', gap: 1, flexBasis: { xs: '100%', sm: 'auto' } }}
      >
        <Button {...NEUTRAL_BUTTON} aria-label={t('pending.dismissAria')} onClick={onDismiss}>
          {t('pending.dismissConfirm.confirmLabel')}
        </Button>
        <Button variant="contained" aria-label={t('pending.confirmAria')} onClick={onConfirm}>
          {t('pending.confirmButton')}
        </Button>
      </Stack>
    </Stack>
  )
}
