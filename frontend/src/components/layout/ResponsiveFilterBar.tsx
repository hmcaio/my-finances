import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Badge,
  Box,
  Button,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  type SxProps,
  type Theme,
} from '@mui/material'
import FilterListIcon from '@mui/icons-material/FilterList'
import { useIsMobile } from '../../hooks/useBreakpointBand'
import { ResponsiveDialog } from '../feedback/ResponsiveDialog'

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
 * like the old row. Below `sm`: a "Filters" button with an active-count badge that opens a
 * full-screen sheet holding the same controls. Filters apply as they change (the page owns their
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

  return (
    <Box sx={[{ mb: 2 }, ...(Array.isArray(sx) ? sx : [sx])]}>
      <Button
        variant="outlined"
        startIcon={
          <Badge badgeContent={activeCount} color="primary">
            <FilterListIcon />
          </Badge>
        }
        aria-label={
          activeCount > 0
            ? t('filterBar.filtersActive', { count: activeCount })
            : t('filterBar.filters')
        }
        onClick={() => setOpen(true)}
      >
        {t('filterBar.filters')}
      </Button>
      <ResponsiveDialog open={open} onClose={() => setOpen(false)}>
        <DialogTitle>{t('filterBar.filters')}</DialogTitle>
        <DialogContent>
          <Stack sx={{ gap: 2, pt: 1 }}>{children}</Stack>
        </DialogContent>
        <DialogActions>
          {onClear && (
            <Button onClick={onClear} disabled={activeCount === 0}>
              {t('filterBar.clearFilters')}
            </Button>
          )}
          <Button onClick={() => setOpen(false)} variant="contained">
            {t('filterBar.done')}
          </Button>
        </DialogActions>
      </ResponsiveDialog>
    </Box>
  )
}
