import { useTranslation } from 'react-i18next'
import type { PendingRecurringOccurrence } from '../../../api/recurringTemplates/recurringTemplates'
import { useDismissPendingOccurrence } from '../../../api/recurringTemplates/recurringTemplatesQueries'
import { ConfirmDialog } from '../../../components/feedback/ConfirmDialog'
import { useAction } from '../../../hooks/useAction'

interface DismissOccurrenceDialogProps {
  /** The occurrence to dismiss; `null` keeps the dialog closed. */
  occurrence: PendingRecurringOccurrence | null
  onClose: () => void
  /** Receives a failed dismissal's message; the dialog stays open. */
  onError: (message: string | null) => void
}

/** Asks before skipping a pending recurring occurrence. */
export function DismissOccurrenceDialog({
  occurrence,
  onClose,
  onError,
}: DismissOccurrenceDialogProps) {
  const { t } = useTranslation('recurringTemplates')
  const mutation = useDismissPendingOccurrence()
  const action = useAction(onError)

  async function handleDismiss() {
    if (occurrence && (await action.run(() => mutation.mutateAsync(occurrence.id)))) onClose()
  }

  return (
    <ConfirmDialog
      open={occurrence !== null}
      title={t('pending.dismissConfirm.title')}
      body={t('pending.dismissConfirm.body')}
      confirmLabel={t('pending.dismissConfirm.confirmLabel')}
      loading={action.pending}
      onConfirm={() => void handleDismiss()}
      onCancel={onClose}
    />
  )
}
