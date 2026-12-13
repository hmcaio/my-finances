import { useId, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Box,
  Button,
  Drawer,
  IconButton,
  Stack,
  Typography,
  type SxProps,
  type Theme,
} from '@mui/material'
import CloseIcon from '@mui/icons-material/Close'
import { useIsMobile } from '../../hooks/useBreakpointBand'
import { HEADING_FONT } from '../../theme'
import { NEUTRAL_BUTTON } from '../display/cardSx'
import { DIALOG_ACTIONS_SX } from '../feedback/dialogSx'

interface ResponsiveFilterBarProps {
  /** The filter controls (controlled by the page, as before). They render once: inline from `sm`
   * up, inside the sheet below it, so ids and labels never duplicate. */
  children: ReactNode
  /** How many filters differ from their default; shown as the badge on the mobile button. */
  activeCount: number
  /** Per-site additions, after the bar's own spacing (a bar on a card's title row drops it). */
  sx?: SxProps<Theme>
  /** Resets the filters. Offered as "Clear" (inline when something is active, and in the sheet). */
  onClear?: () => void
}

/**
 * Filter row for list pages (F021). From `sm` up: the controls in an inline wrapping bar, exactly
 * like the old row. Below `sm`: a "Filters · n" button (n active) that opens a bottom sheet
 * (F049) holding the same controls. Filters apply as they change (the page owns their
 * state), so the sheet has no Apply step: "Done" just closes it, "Clear" calls `onClear`.
 */
export function ResponsiveFilterBar({
  children,
  activeCount,
  onClear,
  sx,
}: ResponsiveFilterBarProps) {
  const { t } = useTranslation()
  const isMobile = useIsMobile()
  const [open, setOpen] = useState(false)
  const titleId = useId()

  if (!isMobile) {
    return (
      <Stack
        direction="row"
        sx={[
          { flexWrap: 'wrap', gap: 2, alignItems: 'center', mb: 2 },
          ...(Array.isArray(sx) ? sx : [sx]),
        ]}
      >
        {children}
        {onClear && activeCount > 0 && (
          <Button onClick={onClear}>{t('filterBar.clearFilters')}</Button>
        )}
      </Stack>
    )
  }

  const close = () => setOpen(false)
  return (
    <Box sx={[{ mb: 2 }, ...(Array.isArray(sx) ? sx : [sx])]}>
      <Button
        variant="outlined"
        aria-label={
          activeCount > 0
            ? t('filterBar.filtersActive', { count: activeCount })
            : t('filterBar.filters')
        }
        onClick={() => setOpen(true)}
        sx={{ borderRadius: '999px' }}
      >
        {activeCount > 0 ? `${t('filterBar.filters')} · ${activeCount}` : t('filterBar.filters')}
      </Button>
      <Drawer
        anchor="bottom"
        open={open}
        onClose={close}
        slotProps={{
          paper: {
            role: 'dialog',
            'aria-modal': true,
            'aria-labelledby': titleId,
            sx: {
              maxHeight: '90%',
              borderTopLeftRadius: 16,
              borderTopRightRadius: 16,
              backgroundImage: 'none',
              borderTop: 1,
              borderColor: 'divider',
              pb: 'env(safe-area-inset-bottom, 0px)',
            },
          },
        }}
      >
        <Box
          aria-hidden="true"
          sx={{
            alignSelf: 'center',
            flexShrink: 0,
            width: 36,
            height: 4,
            mt: 1,
            borderRadius: 2,
            bgcolor: 'divider',
          }}
        />
        <Stack direction="row" sx={{ alignItems: 'center', gap: 1, pl: 2, pr: 1, py: 0.5 }}>
          <Typography
            id={titleId}
            component="h2"
            sx={{ flex: 1, fontFamily: HEADING_FONT, fontWeight: 700, fontSize: 17 }}
          >
            {t('filterBar.filters')}
          </Typography>
          <IconButton aria-label={t('dialog.close')} onClick={close}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </Stack>
        <Box sx={{ overflowY: 'auto', flex: '1 1 auto', minHeight: 0, px: 2, pt: 1, pb: 2 }}>
          <Stack sx={{ gap: 2 }}>{children}</Stack>
        </Box>
        <Stack direction="row" sx={DIALOG_ACTIONS_SX}>
          {onClear && (
            <Button {...NEUTRAL_BUTTON} onClick={onClear} disabled={activeCount === 0}>
              {t('filterBar.clearFilters')}
            </Button>
          )}
          <Button onClick={close} variant="contained">
            {t('filterBar.done')}
          </Button>
        </Stack>
      </Drawer>
    </Box>
  )
}
