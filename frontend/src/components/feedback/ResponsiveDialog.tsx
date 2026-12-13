import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, Dialog, DialogTitle, IconButton, Stack, type DialogProps } from '@mui/material'
import CloseIcon from '@mui/icons-material/Close'
import { useIsMobile } from '../../hooks/useBreakpointBand'
import { HEADING_FONT } from '../../theme'

/**
 * MUI `Dialog` that goes full-screen below `sm` (F021), so a form dialog gets the whole phone
 * screen instead of a cramped floating card. Same props as `Dialog` (`fullScreen` is decided here);
 * compose `DialogHeader` / `DialogContent` / `DialogActions` and `FormGrid` inside it as usual.
 * `ConfirmDialog` stays a plain `Dialog`: a short confirmation reads better as a card.
 */
export function ResponsiveDialog(props: Omit<DialogProps, 'fullScreen'>) {
  const isMobile = useIsMobile()
  return <Dialog {...props} fullScreen={isMobile} />
}

interface DialogHeaderProps {
  title: ReactNode
  /** The ✕ button. */
  onClose: () => void
  /** A save is in flight: the ✕ is disabled. */
  busy?: boolean
}

/**
 * The title row of a form dialog (F049): title then ✕ from `sm`; below it a 56px top bar with the ✕
 * first. The title names the dialog.
 */
export function DialogHeader({ title, onClose, busy = false }: DialogHeaderProps) {
  const { t } = useTranslation('common')
  return (
    <Stack
      direction={{ xs: 'row-reverse', sm: 'row' }}
      sx={{
        flexShrink: 0,
        alignItems: 'center',
        justifyContent: 'flex-end',
        gap: 1,
        minHeight: 56,
        pl: { xs: 1, sm: 3 },
        pr: { xs: 2, sm: 2 },
        pt: { sm: 1.5 },
        borderBottom: { xs: 1, sm: 0 },
        borderColor: { xs: 'divider', sm: 'transparent' },
      }}
    >
      <DialogTitle
        sx={{
          p: 0,
          flex: { sm: 1 },
          minWidth: 0,
          fontFamily: HEADING_FONT,
          fontWeight: 700,
          fontSize: { xs: 17, sm: 20 },
          overflowWrap: 'anywhere',
        }}
      >
        {title}
      </DialogTitle>
      <IconButton aria-label={t('dialog.close')} onClick={onClose} disabled={busy}>
        <CloseIcon fontSize="small" />
      </IconButton>
    </Stack>
  )
}

/** Grid for form fields: one column at `xs`, `columns` (default 2) from `sm` up. Spanning children
 * can set `sx={FORM_GRID_FULL_ROW}` (`layout/layoutSx`). */
const formGridSx = (columns: number) => ({
  display: 'grid',
  gap: 2,
  gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: `repeat(${columns}, minmax(0, 1fr))` },
})

export function FormGrid({ columns = 2, children }: { columns?: number; children: ReactNode }) {
  return <Box sx={formGridSx(columns)}>{children}</Box>
}
