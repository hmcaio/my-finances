import type { FormEvent, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, Button, DialogActions, Stack, Typography } from '@mui/material'
import { useIsMobile } from '../../hooks/useBreakpointBand'
import { NEUTRAL_BUTTON } from '../display/cardSx'
import { DIALOG_ACTIONS_SX } from './dialogSx'
import { FormDialogContent } from './FormDialogContent'

interface FormDialogSectionsProps {
  /** The fields (and the error banner above them); give required ones `required`. */
  children: ReactNode
  /** Cancel button. */
  onCancel: () => void
  /** The draft is valid; the primary button stays disabled until it is. */
  canSubmit: boolean
  /** A save is in flight: Cancel and the primary button are disabled. */
  busy: boolean
  /** Label of the primary (`type="submit"`) button. */
  submitLabel: string
  /** Buttons rendered between Cancel and the primary button (e.g. "Add and new"). */
  extraActions?: ReactNode
  /** Full-width strip that stays in view between the body and the actions row. */
  aboveActions?: ReactNode
}

/**
 * The scrolling body and the actions row (Cancel, extra actions, the `type="submit"` primary button)
 * every `FormDialog` has, with the "Fields marked * are required" hint. Rendered inside a `<form>`:
 * `FormDialog` makes the dialog paper that form, `FormDialogPane` a form of its own. The hint is at
 * the left of the actions row from `sm`; on a phone it ends the body, so it cannot push the buttons
 * off the screen (F040, F049).
 */
export function FormDialogSections({
  children,
  onCancel,
  canSubmit,
  busy,
  submitLabel,
  extraActions,
  aboveActions,
}: FormDialogSectionsProps) {
  const { t } = useTranslation('common')
  const isMobile = useIsMobile()
  const hint = (
    <Typography variant="caption" sx={{ color: 'text.secondary' }}>
      {t('form.requiredHint')}
    </Typography>
  )
  return (
    <>
      <FormDialogContent>
        {children}
        {isMobile && <Box sx={{ mt: 2 }}>{hint}</Box>}
      </FormDialogContent>
      {aboveActions}
      <DialogActions disableSpacing sx={DIALOG_ACTIONS_SX}>
        {!isMobile && <Box sx={{ flex: 1, minWidth: 0 }}>{hint}</Box>}
        <Button {...NEUTRAL_BUTTON} onClick={onCancel} disabled={busy}>
          {t('actions.cancel')}
        </Button>
        {extraActions}
        <Button type="submit" variant="contained" disabled={busy || !canSubmit}>
          {submitLabel}
        </Button>
      </DialogActions>
    </>
  )
}

interface FormDialogPaneProps extends FormDialogSectionsProps {
  /** The primary action; only called while `canSubmit` and not `busy`. */
  onSubmit: () => void
}

/**
 * A form that lives inside a dialog the caller owns (F040): for a dialog whose body changes while
 * it stays open (the Ledger's New entry dialog swaps its forms when the type toggle moves), so the
 * `<form>` cannot be the dialog paper as in `FormDialog`. It is a flex column of its own, so the
 * body still scrolls and the actions stay put in a full-screen phone dialog. The same rules as
 * `FormDialog`: `noValidate`, Enter in a single-line field submits the primary action only while
 * `canSubmit && !busy`, and the buttons in `extraActions` must be `type="button"`.
 */
export function FormDialogPane({ onSubmit, ...sections }: FormDialogPaneProps) {
  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (sections.canSubmit && !sections.busy) onSubmit()
  }
  return (
    <Stack
      component="form"
      noValidate
      onSubmit={handleSubmit}
      sx={{ flex: '1 1 auto', minHeight: 0 }}
    >
      <FormDialogSections {...sections} />
    </Stack>
  )
}
