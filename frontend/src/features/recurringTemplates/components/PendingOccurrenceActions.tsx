import { useTranslation } from 'react-i18next'
import { Button, Stack, type SxProps, type Theme } from '@mui/material'
import { NEUTRAL_BUTTON } from '../../../components/display/cardSx'

interface PendingOccurrenceActionsProps {
  onConfirm: () => void
  onDismiss: () => void
  /** How the pair sits in its row. */
  sx?: SxProps<Theme>
}

/** A waiting occurrence's Dismiss and Confirm. */
export function PendingOccurrenceActions({
  onConfirm,
  onDismiss,
  sx,
}: PendingOccurrenceActionsProps) {
  const { t } = useTranslation('recurringTemplates')
  return (
    <Stack
      direction="row"
      sx={[{ justifyContent: 'flex-end', gap: 1 }, ...(Array.isArray(sx) ? sx : [sx])]}
    >
      <Button {...NEUTRAL_BUTTON} aria-label={t('pending.dismissAria')} onClick={onDismiss}>
        {t('pending.dismissConfirm.confirmLabel')}
      </Button>
      <Button variant="contained" aria-label={t('pending.confirmAria')} onClick={onConfirm}>
        {t('pending.confirmButton')}
      </Button>
    </Stack>
  )
}
