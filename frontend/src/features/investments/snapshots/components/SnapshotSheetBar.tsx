import type { RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, Button, Paper, Stack, Typography } from '@mui/material'
import { TAB_BAR_OFFSET, WRAP_ANYWHERE } from '../../../../components/layout/layoutSx'
import { useIsMobile } from '../../../../hooks/useBreakpointBand'
import { formatDate } from '../../../../i18n/format'
import { useLocale } from '../../../../providers/locale/useLocale'

interface SnapshotSheetBarProps {
  filled: number
  total: number
  /** `YYYY-MM-DD`, or empty while the date field is. */
  date: string
  canSave: boolean
  saveButtonRef: RefObject<HTMLButtonElement | null>
}

/**
 * The snapshot sheet's action bar (F049): sticky at the bottom of the content, above the phone's tab
 * bar, so Save stays in reach on a long sheet. It submits the sheet's form.
 */
export function SnapshotSheetBar({
  filled,
  total,
  date,
  canSave,
  saveButtonRef,
}: SnapshotSheetBarProps) {
  const { t } = useTranslation('investmentSnapshots')
  const { locale } = useLocale()
  const isMobile = useIsMobile()
  return (
    <Paper
      component="section"
      variant="outlined"
      aria-label={t('sheet.bar.aria')}
      sx={{
        position: 'sticky',
        bottom: isMobile ? `calc(8px + ${TAB_BAR_OFFSET})` : 16,
        zIndex: 1,
        px: 2.25,
        py: 1.75,
        bgcolor: 'raised',
      }}
    >
      <Stack direction="row" sx={{ gap: 1.5, alignItems: 'center' }}>
        <Typography
          variant="body2"
          aria-live="polite"
          sx={{ flex: 1, minWidth: 0, ...WRAP_ANYWHERE }}
        >
          <strong>{t('sheet.bar.filled', { filled, total })}</strong>
          {date && (
            <Box component="span" sx={{ color: 'text.secondary' }}>
              {' · '}
              {t('sheet.bar.savedAsOf', { date: formatDate(date, locale) })}
            </Box>
          )}
        </Typography>
        <Button ref={saveButtonRef} type="submit" variant="contained" disabled={!canSave}>
          {t('sheet.bar.save')}
        </Button>
      </Stack>
    </Paper>
  )
}
