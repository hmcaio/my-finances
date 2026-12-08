import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, Button, Paper, Stack, Typography } from '@mui/material'
import DownloadIcon from '@mui/icons-material/Download'
import { TAB_BAR_OFFSET, WRAP_ANYWHERE } from '../../../components/layout/layoutSx'
import { useIsMobile } from '../../../hooks/useBreakpointBand'

interface GenerateBarProps {
  count: number
  /** What the selection will download. */
  fileName: string
  pending: boolean
  onGenerate: () => void
  /** What the last attempt said, kept beside the button that made it. */
  children?: ReactNode
}

/**
 * The reports page's action bar (F046): sticky at the bottom of the content, above the phone's tab
 * bar, so Generate stays in reach on a long page.
 */
export function GenerateBar({ count, fileName, pending, onGenerate, children }: GenerateBarProps) {
  const { t } = useTranslation('reports')
  const isMobile = useIsMobile()
  return (
    <Box
      sx={{
        position: 'sticky',
        bottom: isMobile ? `calc(8px + ${TAB_BAR_OFFSET})` : 16,
        zIndex: 1,
        mt: 2,
      }}
    >
      {children}
      <Paper
        component="section"
        variant="outlined"
        aria-label={t('generateBar.aria')}
        sx={{ px: 2, py: 1.5, bgcolor: 'raised' }}
      >
        <Stack direction="row" sx={{ gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
          <Typography
            variant="body2"
            aria-live="polite"
            sx={{ flex: '1 1 200px', minWidth: 0, ...WRAP_ANYWHERE }}
          >
            {count === 0 ? (
              t('generateBar.none')
            ) : (
              <>
                <strong>{t('generateBar.selected', { count })}</strong>
                <Box component="span" sx={{ color: 'text.secondary' }}>
                  {' · '}
                  {t('generateBar.downloads', { fileName })}
                </Box>
              </>
            )}
          </Typography>
          <Button
            variant="contained"
            startIcon={<DownloadIcon />}
            onClick={onGenerate}
            disabled={count === 0 || pending}
          >
            {pending ? t('generatingButton') : t('generateButton')}
          </Button>
        </Stack>
      </Paper>
    </Box>
  )
}
