import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
} from '@mui/material'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ErrorAlert } from './ErrorAlert'

interface ConfirmDialogProps {
  open: boolean
  title: ReactNode
  body: ReactNode
  confirmLabel: string
  loading: boolean
  /** A failed confirm's message, shown inside the dialog, which stays open (the page banner is behind it). */
  error: string | null
  onDismissError: () => void
  onConfirm: () => void
  onCancel: () => void
}

/**
 * Destructive-action confirmation dialog (delete/close/dismiss), previously copy-pasted into
 * several feature pages with only the title/body/button text differing. `open` controls visibility
 * the same way a `target !== null` check did at each call site - callers keep owning that state.
 * The caller closes it only on success, hides its own page banner while it is open and clears
 * `error` on open and on cancel. Escape and a backdrop click do nothing while `loading`, so a late
 * failure cannot land behind a closed dialog.
 */
export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  loading,
  error,
  onDismissError,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const { t } = useTranslation()
  return (
    <Dialog open={open} onClose={loading ? undefined : onCancel}>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        <ErrorAlert message={error} onDismiss={onDismissError} />
        <DialogContentText>{body}</DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={onCancel} disabled={loading}>
          {t('actions.cancel')}
        </Button>
        <Button onClick={onConfirm} color="error" disabled={loading} autoFocus>
          {confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
