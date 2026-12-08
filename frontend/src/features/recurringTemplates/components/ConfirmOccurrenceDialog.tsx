import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, DialogActions, DialogTitle, MenuItem, Select, TextField } from '@mui/material'
import { useAccounts } from '../../../api/accounts/accountsQueries'
import { usePaymentMethods } from '../../../api/paymentMethods/paymentMethodsQueries'
import type { PendingRecurringOccurrence } from '../../../api/recurringTemplates/recurringTemplates'
import { useConfirmPendingOccurrence } from '../../../api/recurringTemplates/recurringTemplatesQueries'
import { ErrorAlert } from '../../../components/feedback/ErrorAlert'
import { FormDialogContent } from '../../../components/feedback/FormDialogContent'
import { FormGrid, ResponsiveDialog } from '../../../components/feedback/ResponsiveDialog'
import { DateField } from '../../../components/inputs/DateField'
import { useAction } from '../../../hooks/useAction'
import { translateSeedName } from '../../../i18n/seedNames'

interface ConfirmOccurrenceDialogProps {
  /** The occurrence to confirm; `null` keeps the dialog closed. */
  occurrence: PendingRecurringOccurrence | null
  /** The template's account, which the account field starts on. */
  defaultAccountId: string
  onClose: () => void
}

/**
 * Confirms a pending recurring occurrence through a pre-filled, fully overridable form (PRD
 * S5.7/S6.5): amount, date and account start from the occurrence and its template; the payment
 * method, which a template has no default for, is always required.
 */
export function ConfirmOccurrenceDialog({
  occurrence,
  defaultAccountId,
  onClose,
}: ConfirmOccurrenceDialogProps) {
  const { t } = useTranslation(['recurringTemplates', 'common'])
  const accounts = useAccounts().data
  const paymentMethods = usePaymentMethods().data
  const mutation = useConfirmPendingOccurrence()
  const [error, setError] = useState<string | null>(null)
  const action = useAction(setError)

  const [openFor, setOpenFor] = useState<string | null>(null)
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState('')
  const [accountId, setAccountId] = useState('')
  const [paymentMethodId, setPaymentMethodId] = useState('')

  // The fields restart on each opening, and keep their values while the dialog animates away.
  const target = occurrence?.id ?? null
  if (target !== openFor) {
    setOpenFor(target)
    if (occurrence) {
      setAmount(String(occurrence.amount))
      setDate(occurrence.dueDate)
      setAccountId(defaultAccountId)
      setPaymentMethodId('')
      setError(null)
    }
  }

  const valid = Number(amount) > 0 && date !== '' && accountId !== '' && paymentMethodId !== ''

  async function handleConfirm() {
    if (!occurrence || !valid) return
    const confirmed = await action.run(() =>
      mutation.mutateAsync({
        id: occurrence.id,
        amount: Number(amount),
        date,
        accountId,
        paymentMethodId,
      }),
    )
    if (confirmed) onClose()
  }

  return (
    <ResponsiveDialog open={occurrence !== null} onClose={action.pending ? undefined : onClose}>
      <DialogTitle>{t('recurringTemplates:pending.confirmDialogTitle')}</DialogTitle>
      <FormDialogContent>
        <ErrorAlert message={error} onDismiss={() => setError(null)} />
        <FormGrid>
          <TextField
            label={t('recurringTemplates:amountLabel')}
            type="number"
            size="small"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            slotProps={{ htmlInput: { step: '0.01', min: '0.01' } }}
          />
          <DateField
            label={t('recurringTemplates:pending.dateLabel')}
            size="small"
            value={date}
            onChange={setDate}
          />
          <Select
            size="small"
            displayEmpty
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            aria-label={t('recurringTemplates:pending.accountLabel')}
          >
            <MenuItem value="" disabled>
              {t('recurringTemplates:pending.accountLabel')}
            </MenuItem>
            {accounts?.map((a) => (
              <MenuItem key={a.id} value={a.id}>
                {a.name}
              </MenuItem>
            ))}
          </Select>
          <Select
            size="small"
            displayEmpty
            value={paymentMethodId}
            onChange={(e) => setPaymentMethodId(e.target.value)}
            aria-label={t('recurringTemplates:pending.paymentMethodLabel')}
          >
            <MenuItem value="" disabled>
              {t('recurringTemplates:pending.paymentMethodLabel')}
            </MenuItem>
            {paymentMethods?.map((p) => (
              <MenuItem key={p.id} value={p.id}>
                {translateSeedName('paymentMethods', p.name, t)}
              </MenuItem>
            ))}
          </Select>
        </FormGrid>
      </FormDialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={action.pending}>
          {t('common:actions.cancel')}
        </Button>
        <Button
          variant="contained"
          disabled={action.pending || !valid}
          onClick={() => void handleConfirm()}
        >
          {t('recurringTemplates:pending.confirmButton')}
        </Button>
      </DialogActions>
    </ResponsiveDialog>
  )
}
