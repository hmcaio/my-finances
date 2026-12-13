import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Typography } from '@mui/material'
import type {
  OpeningPosition,
  OpeningPositionRequest,
} from '../../../../api/investments/products/investmentOpeningPositions'
import { ErrorAlert } from '../../../../components/feedback/ErrorAlert'
import { FormDialogPane } from '../../../../components/feedback/FormDialogPane'
import {
  DialogHeader,
  FormGrid,
  ResponsiveDialog,
} from '../../../../components/feedback/ResponsiveDialog'
import {
  draftOf,
  emptyOpeningPositionDraft,
  openingPositionRequestOf,
  type OpeningPositionDraft,
} from '../lib/openingPositionDraft'
import { OpeningPositionFields } from './OpeningPositionFields'

interface OpeningPositionDialogProps {
  open: boolean
  /** The position being edited; `null` adds one. */
  position: OpeningPosition | null
  saving: boolean
  /** A save error, shown inside the dialog (the page banner sits behind it). */
  error: string | null
  onDismissError: () => void
  onSave: (request: OpeningPositionRequest) => void
  onClose: () => void
}

/**
 * Add/edit dialog of a holding's opening position (F038, ADR 0033). The form mounts fresh for each
 * open (`DialogBody` is only rendered while open), so Cancel, Esc and a saved add all reopen with
 * the as-of date at today. An edit starts from the stored values; the current value is not stored
 * on the position, so it starts empty (leave it empty to keep the snapshots as they are).
 */
export function OpeningPositionDialog({
  open,
  position,
  saving,
  error,
  onDismissError,
  onSave,
  onClose,
}: OpeningPositionDialogProps) {
  const { t } = useTranslation(['investmentProducts', 'common'])
  return (
    <ResponsiveDialog open={open} onClose={saving ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogHeader
        title={
          position
            ? t('investmentProducts:openingPosition.editDialogTitle')
            : t('investmentProducts:openingPosition.addDialogTitle')
        }
        onClose={onClose}
        busy={saving}
      />
      {open && (
        <DialogBody
          position={position}
          saving={saving}
          error={error}
          onDismissError={onDismissError}
          onSave={onSave}
          onClose={onClose}
        />
      )}
    </ResponsiveDialog>
  )
}

function DialogBody({
  position,
  saving,
  error,
  onDismissError,
  onSave,
  onClose,
}: Omit<OpeningPositionDialogProps, 'open'>) {
  const { t } = useTranslation(['investmentProducts', 'common'])
  const [draft, setDraft] = useState<OpeningPositionDraft>(() =>
    position ? draftOf(position) : emptyOpeningPositionDraft(),
  )
  const request = openingPositionRequestOf(draft)
  return (
    <FormDialogPane
      onSubmit={() => request && onSave(request)}
      canSubmit={request !== null}
      busy={saving}
      submitLabel={t('investmentProducts:openingPosition.saveButton')}
      onCancel={onClose}
    >
      <ErrorAlert message={error} onDismiss={onDismissError} />
      <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>
        {t('investmentProducts:openingPosition.noCashNote')}
      </Typography>
      <FormGrid>
        <OpeningPositionFields
          draft={draft}
          onChange={setDraft}
          currentValueHelper={t('investmentProducts:openingPosition.currentValueHelper')}
        />
      </FormGrid>
    </FormDialogPane>
  )
}
