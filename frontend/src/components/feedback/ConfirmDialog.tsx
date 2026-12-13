import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  IconButton,
  Stack,
} from '@mui/material'
import CloseIcon from '@mui/icons-material/Close'
import { useId, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useIsMobile } from '../../hooks/useBreakpointBand'
import { HEADING_FONT } from '../../theme'
import { NEUTRAL_BUTTON } from '../display/cardSx'
import { toneSx } from '../display/toneSx'
import { ErrorAlert } from './ErrorAlert'

interface ConfirmDialogProps {
  open: boolean
  title: ReactNode
  body: ReactNode
  confirmLabel: string
  /** What the action also does, in a fixed sentence set apart under the body (F049). */
  consequence?: ReactNode
  /** Fills the confirm button: for an action that cannot be undone. */
  danger?: boolean
  loading: boolean
  /** A failed confirm's message, shown inside the dialog, which stays open (the page banner is behind it). */
  error: string | null
  onDismissError: () => void
  onConfirm: () => void
  onCancel: () => void
}

/**
 * Destructive-action confirmation dialog (delete/close/dismiss), previously copy-pasted into
 * several feature pages with only the title/body/button text differing. A card of at most 440px at
 * every width, never full screen; the ✕ is left out on a phone, where Cancel is as close. `open`
 * controls visibility the same way a `target !== null` check did at each call site - callers keep
 * owning that state. The caller closes it only on success, hides its own page banner while it is
 * open and clears `error` on open and on cancel. Escape and a backdrop click do nothing while
 * `loading`, so a late failure cannot land behind a closed dialog.
 */
export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  consequence,
  danger = false,
  loading,
  error,
  onDismissError,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const { t } = useTranslation()
  const isMobile = useIsMobile()
  const descriptionId = useId()
  return (
    <Dialog
      open={open}
      onClose={loading ? undefined : onCancel}
      fullWidth
      aria-describedby={descriptionId}
      slotProps={{ paper: { sx: { maxWidth: 440, m: 2, width: 'calc(100% - 32px)' } } }}
    >
      <Stack direction="row" sx={{ alignItems: 'center', gap: 1, pl: { xs: 2.5, sm: 3 }, pr: 2 }}>
        <DialogTitle
          sx={{
            flex: 1,
            minWidth: 0,
            px: 0,
            pt: 2.5,
            pb: 1,
            fontFamily: HEADING_FONT,
            fontWeight: 700,
            fontSize: { xs: 17, sm: 20 },
            overflowWrap: 'anywhere',
          }}
        >
          {title}
        </DialogTitle>
        {!isMobile && (
          <IconButton aria-label={t('dialog.close')} onClick={onCancel} disabled={loading}>
            <CloseIcon fontSize="small" />
          </IconButton>
        )}
      </Stack>
      <DialogContent sx={{ px: { xs: 2.5, sm: 3 }, pb: 1.5 }}>
        <ErrorAlert message={error} onDismiss={onDismissError} />
        <Box id={descriptionId}>
          <DialogContentText variant="body2">{body}</DialogContentText>
          {consequence && (
            <Stack
              direction="row"
              sx={[
                { mt: 1.5, gap: 1.25, px: 1.5, py: 1.25, borderRadius: '10px', fontSize: 13 },
                toneSx('gold'),
              ]}
            >
              <span aria-hidden="true">!</span>
              <span>{consequence}</span>
            </Stack>
          )}
        </Box>
      </DialogContent>
      <DialogActions
        disableSpacing
        sx={{
          gap: 1.25,
          px: { xs: 2.5, sm: 3 },
          pt: 0.5,
          pb: 2.5,
          '& > button': { flex: { xs: 1, sm: 'none' } },
        }}
      >
        <Button {...NEUTRAL_BUTTON} onClick={onCancel} disabled={loading}>
          {t('actions.cancel')}
        </Button>
        <Button
          variant={danger ? 'contained' : 'text'}
          color="error"
          onClick={onConfirm}
          disabled={loading}
          autoFocus
        >
          {confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
