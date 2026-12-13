import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, Button, Stack, TextField, Typography } from '@mui/material'
import type { Account, AccountType } from '../../../api/accounts/accounts'
import { useCreateAccount } from '../../../api/accounts/accountsQueries'
import { defaultErrorMessage } from '../../../api/core/apiError'
import { FormGrid } from '../../../components/feedback/ResponsiveDialog'
import { today } from '../../../utils/localDate'
import { InstitutionSelect } from '../../institutions/InstitutionSelect'
import { AccountTypeTiles } from './AccountTypeTiles'
import { FormDialogPane } from '../../../components/feedback/FormDialogPane'
import { FORM_GRID_FULL_ROW } from '../../../components/layout/layoutSx'
import { DateField } from '../../../components/inputs/DateField'

interface AccountCreateFormProps {
  /** Called with the created account once the backend accepted it. Lists refetch on their own. */
  onCreated?: (account: Account) => void
  /** Called with a message when creation fails, and with `null` when a new attempt starts. */
  onError: (message: string | null) => void
  submitLabel?: string
  /**
   * Lays the form out for a `ResponsiveDialog` (F021): a `FormDialogPane` (F049) with the fields
   * in a one-column-on-phone `FormGrid`. The caller supplies the dialog and its title. Off (default, the onboarding screen's only remaining inline caller -
   * the account list's Add button uses dialog mode), the same `FormGrid` renders directly on the
   * page with the submit button below it, so the full-page flow also stacks to one column below
   * `sm` instead of just wrapping.
   */
  dialog?: boolean
  /** Dialog mode: shown above the fields (the caller's error banner), so a save error is visible. */
  banner?: ReactNode
  /** Dialog mode: renders a Cancel button. */
  onCancel?: () => void
}

/**
 * The create-account fields and submit button, shared by the account list (F003) and the
 * onboarding screen (F011). Institution is mandatory but preselected to the built-in "No
 * institution" row (F017); an INVESTMENT account has no opening balance or date (its value comes
 * from snapshots). The caller owns error display and what happens to the created account.
 */
export function AccountCreateForm({
  onCreated,
  onError,
  submitLabel,
  dialog = false,
  banner,
  onCancel,
}: AccountCreateFormProps) {
  const { t } = useTranslation(['accounts', 'common'])
  const resolvedSubmitLabel = submitLabel ?? t('common:actions.add')
  const [name, setName] = useState('')
  // `undefined` until InstitutionSelect reports its default (the built-in "No institution" row).
  const [institutionId, setInstitutionId] = useState<string | undefined>()
  const [type, setType] = useState<AccountType>('CHECKING')
  const [openingBalance, setOpeningBalance] = useState('0')
  const [openingBalanceDate, setOpeningBalanceDate] = useState(today)
  const [adding, setAdding] = useState(false)
  const createMutation = useCreateAccount()

  async function handleAdd() {
    if (!name.trim() || !institutionId) return
    onError(null)
    setAdding(true)
    try {
      const created = await createMutation.mutateAsync({
        name: name.trim(),
        institutionId,
        type,
        ...(type === 'INVESTMENT'
          ? {}
          : { openingBalance: Number(openingBalance), openingBalanceDate }),
      })
      setName('')
      setInstitutionId(undefined)
      setType('CHECKING')
      setOpeningBalance('0')
      onCreated?.(created)
    } catch (err) {
      onError(defaultErrorMessage(err))
    } finally {
      setAdding(false)
    }
  }

  const tiles = (
    <Box sx={FORM_GRID_FULL_ROW}>
      <AccountTypeTiles value={type} onChange={setType} />
    </Box>
  )
  const fields = (
    <>
      {tiles}
      <TextField
        label={t('accounts:createForm.nameLabel')}
        size="small"
        value={name}
        onChange={(e) => setName(e.target.value)}
        required
        // Inline (onboarding) this is a page, not a dialog.
        autoFocus={dialog}
      />
      <InstitutionSelect value={institutionId} onChange={setInstitutionId} required fullWidth />
      {type !== 'INVESTMENT' && (
        <>
          <TextField
            label={t('accounts:createForm.openingBalanceLabel')}
            size="small"
            type="number"
            value={openingBalance}
            onChange={(e) => setOpeningBalance(e.target.value)}
            required
            slotProps={{ htmlInput: { step: '0.01' } }}
          />
          <DateField
            label={t('accounts:createForm.openingBalanceDateLabel')}
            size="small"
            value={openingBalanceDate}
            onChange={setOpeningBalanceDate}
            required
          />
        </>
      )}
    </>
  )
  const canSubmit = Boolean(name.trim() && institutionId)

  if (dialog) {
    return (
      <FormDialogPane
        onSubmit={() => void handleAdd()}
        canSubmit={canSubmit}
        busy={adding}
        submitLabel={resolvedSubmitLabel}
        onCancel={() => onCancel?.()}
      >
        {banner}
        <FormGrid>{fields}</FormGrid>
      </FormDialogPane>
    )
  }

  return (
    <Stack sx={{ gap: 3 }}>
      <FormGrid>{fields}</FormGrid>
      <Stack direction="row" sx={{ gap: 2, alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography variant="caption" sx={{ color: 'text.secondary', flexShrink: 0 }}>
          {t('common:form.requiredHint')}
        </Typography>
        <Button
          variant="contained"
          disabled={adding || !canSubmit}
          onClick={() => void handleAdd()}
          sx={{ flex: { xs: 1, sm: 'none' } }}
        >
          {resolvedSubmitLabel}
        </Button>
      </Stack>
    </Stack>
  )
}
