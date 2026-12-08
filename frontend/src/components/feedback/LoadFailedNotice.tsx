import { Button, Stack, Typography } from '@mui/material'
import { useTranslation } from 'react-i18next'

interface LoadFailedNoticeProps {
  /** What failed to load, e.g. the fetch's error message. */
  message: string
  onRetry: () => void
}

/**
 * Inline "this section could not load" feedback with a Retry button. Unlike the dismissible
 * `ErrorAlert` banner, it stays in place until a retry succeeds.
 */
export function LoadFailedNotice({ message, onRetry }: LoadFailedNoticeProps) {
  const { t } = useTranslation()
  return (
    <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'center', gap: 1 }}>
      <Typography sx={{ color: 'text.secondary' }}>
        {t('loadFailed.message', { error: message })}
      </Typography>
      <Button size="small" onClick={onRetry}>
        {t('loadFailed.retry')}
      </Button>
    </Stack>
  )
}
