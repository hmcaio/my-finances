import { useTranslation } from 'react-i18next'
import { ConfirmDialog } from '../../../components/feedback/ConfirmDialog'
import { FormDialog } from '../../../components/feedback/FormDialog'
import { FormGrid } from '../../../components/feedback/ResponsiveDialog'
import type { AccountActions } from '../hooks/useAccountActions'
import { AccountEditFields } from './AccountEditFields'

interface AccountActionDialogsProps {
  actions: AccountActions
  /** The page's error, shown inside the dialogs (the page banner is behind them). */
  error: string | null
  onDismissError: () => void
}

/** The edit-account dialog and the close and delete confirmations. */
export function AccountActionDialogs({
  actions,
  error,
  onDismissError,
}: AccountActionDialogsProps) {
  const { t } = useTranslation(['accounts', 'common'])
  const { edit, close, remove } = actions
  return (
    <>
      <FormDialog
        open={edit.open}
        title={t('accounts:editDialogTitle')}
        onClose={edit.cancel}
        onSubmit={() => void edit.save()}
        canSubmit={edit.valid}
        busy={edit.pending}
        submitLabel={t('accounts:saveChanges')}
        error={error}
        onDismissError={onDismissError}
      >
        <FormGrid>
          <AccountEditFields
            name={edit.name}
            institutionId={edit.institutionId}
            onNameChange={edit.setName}
            onInstitutionChange={edit.setInstitutionId}
          />
        </FormGrid>
      </FormDialog>

      <ConfirmDialog
        open={close.target !== null}
        title={t('accounts:close.title', { name: close.target?.name })}
        body={t('accounts:close.body')}
        consequence={t('common:confirm.consequence.closeAccount')}
        confirmLabel={t('accounts:close.confirmLabel')}
        loading={close.pending}
        error={error}
        onDismissError={onDismissError}
        onConfirm={() => void close.confirm()}
        onCancel={() => actions.askClose(null)}
      />

      <ConfirmDialog
        open={remove.target !== null}
        title={t('accounts:delete.title', { name: remove.target?.name })}
        body={t('accounts:delete.body')}
        consequence={
          remove.target?.openingBalance ? t('common:confirm.consequence.deleteAccount') : undefined
        }
        danger
        confirmLabel={t('accounts:delete.confirmLabel')}
        loading={remove.pending}
        error={error}
        onDismissError={onDismissError}
        onConfirm={() => void remove.confirm()}
        onCancel={() => actions.askDelete(null)}
      />
    </>
  )
}
