import { useTranslation } from 'react-i18next'
import { TextField } from '@mui/material'
import { ConfirmDialog } from '../../../../components/feedback/ConfirmDialog'
import { FormDialog } from '../../../../components/feedback/FormDialog'
import { FormGrid } from '../../../../components/feedback/ResponsiveDialog'
import { isValidSnapshotInput, type SnapshotActions } from '../hooks/useSnapshotActions'
import { formatDate } from '../../../../i18n/format'
import { useLocale } from '../../../../providers/locale/useLocale'
import { DateField } from '../../../../components/inputs/DateField'

interface SnapshotDialogsProps {
  actions: SnapshotActions
  /** The page's error, shown inside the dialogs (the page banner is behind them). */
  error: string | null
  onDismissError: () => void
}

/** The delete-snapshot confirmation and the "Record snapshot" dialog. */
export function SnapshotDialogs({ actions, error, onDismissError }: SnapshotDialogsProps) {
  const { t } = useTranslation('investmentProducts')
  const { locale } = useLocale()
  const { record, remove } = actions
  return (
    <>
      <ConfirmDialog
        open={remove.target !== null}
        title={t('detail.deleteSnapshotTitle')}
        body={t('detail.deleteSnapshotBody', {
          date: remove.target ? formatDate(remove.target.date, locale) : '',
        })}
        confirmLabel={t('detail.deleteSnapshotConfirm')}
        danger
        loading={remove.pending}
        error={error}
        onDismissError={onDismissError}
        onConfirm={() => void remove.confirm()}
        onCancel={() => remove.ask(null)}
      />

      <FormDialog
        open={record.open}
        title={t('detail.recordSnapshotDialogTitle')}
        onClose={record.closeDialog}
        onSubmit={() => void record.submit()}
        canSubmit={isValidSnapshotInput(record.form.date, record.form.balance)}
        busy={record.pending}
        submitLabel={t('detail.recordSnapshotButton')}
        error={error}
        onDismissError={onDismissError}
      >
        <FormGrid>
          <DateField
            label={t('detail.snapshotDateLabel')}
            required
            value={record.form.date}
            onChange={(date) => record.setForm((prev) => ({ ...prev, date }))}
          />
          <TextField
            label={t('detail.balanceLabel')}
            type="number"
            required
            autoFocus
            value={record.form.balance}
            onChange={(e) => record.setForm((prev) => ({ ...prev, balance: e.target.value }))}
            helperText={t('detail.balanceHelperText')}
            slotProps={{ htmlInput: { step: '0.01', min: '0' } }}
          />
        </FormGrid>
      </FormDialog>
    </>
  )
}
