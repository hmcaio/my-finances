import { useTranslation } from 'react-i18next'
import { MenuItem, Select, TextField } from '@mui/material'
import { ConfirmDialog } from '../../../../components/feedback/ConfirmDialog'
import { FormDialog } from '../../../../components/feedback/FormDialog'
import { FormGrid } from '../../../../components/feedback/ResponsiveDialog'
import type { HoldingActions } from '../hooks/useHoldingActions'
import { offeredOrEmpty } from '../../../../utils/selectValue'

interface HoldingDialogsProps {
  actions: HoldingActions
  accountName: (id: string) => string
  /** The page's error, shown inside the dialogs (the page banner is behind them). */
  error: string | null
  onDismissError: () => void
}

/** The add-holding and edit-notes dialogs and the close / delete holding confirmations. */
export function HoldingDialogs({
  actions,
  accountName,
  error,
  onDismissError,
}: HoldingDialogsProps) {
  const { t } = useTranslation(['investmentProducts', 'common'])
  const { add, notes, closing, removing } = actions
  return (
    <>
      <FormDialog
        open={add.open}
        title={t('investmentProducts:detail.addHoldingDialogTitle')}
        onClose={add.close}
        onSubmit={() => void add.submit()}
        canSubmit={add.accountId !== ''}
        busy={add.pending}
        submitLabel={t('investmentProducts:detail.addHoldingButton')}
        error={error}
        onDismissError={onDismissError}
      >
        <FormGrid>
          <Select
            size="small"
            displayEmpty
            required
            autoFocus
            value={offeredOrEmpty(add.availableAccounts, add.accountId)}
            onChange={(e) => add.setAccountId(e.target.value)}
            aria-label={t('investmentProducts:detail.accountLabel')}
          >
            <MenuItem value="" disabled>
              {`${t('investmentProducts:detail.accountLabel')} *`}
            </MenuItem>
            {add.availableAccounts.map((a) => (
              <MenuItem key={a.id} value={a.id}>
                {a.name}
              </MenuItem>
            ))}
          </Select>
          <TextField
            label={t('investmentProducts:detail.notesLabel')}
            size="small"
            multiline
            value={add.notes}
            onChange={(e) => add.setNotes(e.target.value)}
            slotProps={{ htmlInput: { maxLength: 500 } }}
          />
        </FormGrid>
      </FormDialog>

      <FormDialog
        open={notes.edit !== null}
        title={t('investmentProducts:detail.editHoldingNotesTitle')}
        onClose={() => notes.setEdit(null)}
        onSubmit={() => void notes.save()}
        canSubmit
        busy={notes.pending}
        submitLabel={t('common:actions.save')}
        error={error}
        onDismissError={onDismissError}
      >
        <TextField
          label={t('investmentProducts:detail.notesLabel')}
          size="small"
          fullWidth
          multiline
          autoFocus
          value={notes.edit?.value ?? ''}
          onChange={(e) =>
            notes.setEdit((prev) => (prev ? { ...prev, value: e.target.value } : prev))
          }
          slotProps={{ htmlInput: { maxLength: 500 } }}
        />
      </FormDialog>

      <ConfirmDialog
        open={closing.target !== null}
        title={t('investmentProducts:detail.closeHoldingTitle', {
          account: closing.target ? accountName(closing.target.accountId) : '',
        })}
        body={t('investmentProducts:detail.closeHoldingBody')}
        confirmLabel={t('investmentProducts:detail.closeHoldingConfirm')}
        consequence={t('common:confirm.consequence.closeHolding')}
        loading={actions.confirmPending}
        error={error}
        onDismissError={onDismissError}
        onConfirm={() => void closing.confirm()}
        onCancel={() => closing.ask(null)}
      />

      <ConfirmDialog
        open={removing.target !== null}
        title={t('investmentProducts:detail.deleteHoldingTitle', {
          account: removing.target ? accountName(removing.target.accountId) : '',
        })}
        body={t('investmentProducts:detail.deleteHoldingBody')}
        confirmLabel={t('investmentProducts:detail.deleteHoldingConfirm')}
        danger
        loading={actions.confirmPending}
        error={error}
        onDismissError={onDismissError}
        onConfirm={() => void removing.confirm()}
        onCancel={() => removing.ask(null)}
      />
    </>
  )
}
