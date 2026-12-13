import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, Button, Stack, ToggleButton, ToggleButtonGroup } from '@mui/material'
import type { Account } from '../../../api/accounts/accounts'
import { defaultErrorMessage } from '../../../api/core/apiError'
import { useInvestmentHoldingsByAccount } from '../../../api/investments/products/investmentHoldingsQueries'
import { useInvestmentProducts } from '../../../api/investments/products/investmentProductsQueries'
import type { Transfer, TransferDescriptionSuggestion } from '../../../api/transfers/transfers'
import {
  useCreateTransfer,
  useEditTransfer,
  useTransferDescriptionSuggestions,
} from '../../../api/transfers/transfersQueries'
import { FormDialogPane } from '../../../components/feedback/FormDialogPane'
import { FormGrid } from '../../../components/feedback/ResponsiveDialog'
import { useQueryState } from '../../../hooks/queryState'
import {
  buildTransferRequest,
  pickerAccounts,
  type FormMode,
  type TransferCarry,
  type TransferFormPreset,
} from '../lib/transferFormState'
import { isTransferFormValid } from '../lib/transferValidation'
import { TradeLinesFields } from './TradeLinesFields'
import { TradeSettlementStrip } from './TradeSettlementStrip'
import { PlainAmountField, PlainTransferFields } from './PlainTransferFields'
import { TradeAccountFields, TradeTaxesField } from './TradeAccountFields'
import { TransferDateField, TransferDescriptionField } from './TransferCommonFields'
import { NotesField } from '../../../components/inputs/NotesField'
import { useTransferForm } from '../hooks/useTransferForm'
import { FORM_GRID_FULL_ROW } from '../../../components/layout/layoutSx'

export type { TransferCarry, TransferFormPreset }

interface TransferFormProps {
  /** Every account; closed ones are left out of the pickers. */
  accounts: Account[]
  /** A transfer to edit; omit to create one. */
  editing?: Transfer | null
  /** Starts a create with a buy/sell of one product (ignored when editing). */
  preset?: TransferFormPreset | null
  /** Starts a plain create from the previous entry's date and accounts (ignored when editing or presetting). */
  carry?: TransferCarry | null
  /** Called with the saved transfer once the create/edit succeeded. */
  onSaved: (transfer: Transfer) => void
  /**
   * Dialog mode, plain create only (F040): renders "Add and new", which saves and calls this
   * instead of `onSaved`, leaving the dialog open for the caller to restart the form from the
   * saved transfer (`carry`). Never offered for a trade confirmation or an edit.
   */
  onAddAnother?: (saved: Transfer) => void
  /**
   * Reports the form's date and account (From, or the cash account of a trade), and whether the
   * user chose that account (F042), whenever one changes.
   */
  onCarryChange?: (carry: { date: string; accountId: string; accountChosen: boolean }) => void
  /** Called with a message when the save failed, or `null` when a new attempt starts. */
  onError: (message: string | null) => void
  /** Renders a Cancel button when given. */
  onCancel?: () => void
  /**
   * Lays the form out for a `ResponsiveDialog` (F021): fields in one-column-on-phone `FormGrid`s
   * inside `DialogContent`, buttons in `DialogActions`; the caller supplies the dialog and its
   * title. Off (default), the fields wrap in flex rows with the buttons below (the trade dialog of
   * the investment product page).
   */
  dialog?: boolean
  /** Dialog mode: shown above the fields (the caller's error banner), so a save error is visible. */
  banner?: ReactNode
  /** Focuses the first field (Amount; Description on a trade confirmation) when it mounts. */
  autoFocusFirstField?: boolean
  /**
   * The same from an effect on mount (F040, after "Add and new" remounted the form). Explicit,
   * unlike `autoFocusFirstField`, which does not stick on open under the Vite dev server
   * (`docs/conventions/frontend-components.md`).
   */
  focusFirstFieldOnMount?: boolean
  /** Hides the notes behind "+ Add notes" unless the transfer has them (the New entry dialog). */
  collapseNotes?: boolean
}

/**
 * The transfer create/edit form (F005 spec), reworked for multi-line trade confirmations by F027
 * (ADR 0024, superseding F009's one-product-per-transfer shape). A toggle switches between the
 * plain `fromAccount`/`toAccount`/`amount` shape and a trade confirmation: pick the cash account
 * and the INVESTMENT account, then add/remove product lines (side, quantity, unit price, optional
 * resulting balance, "close this holding" shown only for SELL), one shared taxes field, and a
 * read-only net-settlement preview the backend will derive `amount`/direction from on submit (n=1
 * is the default/trivial case, not a separate mode).
 */
export function TransferForm({
  accounts,
  editing = null,
  preset = null,
  carry = null,
  onSaved,
  onAddAnother,
  onCarryChange,
  onError,
  onCancel,
  dialog = false,
  banner,
  autoFocusFirstField = false,
  focusFirstFieldOnMount = false,
  collapseNotes = false,
}: TransferFormProps) {
  const { t } = useTranslation(['transfers', 'common'])
  const {
    form,
    chosen,
    patch,
    applySuggestion,
    suggestionFills,
    setMode,
    setInvestmentAccountId,
    lineActions,
  } = useTransferForm(accounts, editing, preset, carry)
  const [saving, setSaving] = useState(false)
  const firstInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (focusFirstFieldOnMount) firstInputRef.current?.focus()
  }, [focusFirstFieldOnMount])

  const reportedField = form.mode === 'plain' ? 'fromAccountId' : 'cashAccountId'
  const reportedAccountId = form[reportedField]
  const reportedAccountChosen = chosen.has(reportedField)
  useEffect(() => {
    onCarryChange?.({
      date: form.date,
      accountId: reportedAccountId,
      accountChosen: reportedAccountChosen,
    })
  }, [onCarryChange, form.date, reportedAccountId, reportedAccountChosen])

  const { cashOptions, investmentAccounts } = pickerAccounts(accounts)

  const holdingsQuery = useInvestmentHoldingsByAccount(form.investmentAccountId || undefined, {
    enabled: form.mode === 'trade' && form.investmentAccountId !== '',
  })
  useQueryState(holdingsQuery, onError)
  const holdings = form.mode === 'trade' ? holdingsQuery.data : undefined
  const productsQuery = useInvestmentProducts()
  useQueryState(productsQuery, onError)
  const products = productsQuery.data
  const createMutation = useCreateTransfer()
  const editMutation = useEditTransfer()
  const suggestions = useTransferDescriptionSuggestions().data
  const accountName = (id: string) => accounts.find((a) => a.id === id)?.name ?? ''

  function caption(row: TransferDescriptionSuggestion) {
    const fills = suggestionFills(row)
    const names = [fills.fromAccountId, fills.toAccountId]
      .filter(Boolean)
      .map((id) => accountName(id!))
    return names.length > 0 ? t('common:suggestion.fills', { values: names.join(' · ') }) : ''
  }

  const formValid = isTransferFormValid(form)

  async function handleSubmit(another = false) {
    if (!formValid) return
    onError(null)
    setSaving(true)
    try {
      const request = buildTransferRequest(form)
      const saved = editing
        ? await editMutation.mutateAsync({ id: editing.id, ...request })
        : await createMutation.mutateAsync(request)
      if (another) onAddAnother?.(saved)
      else onSaved(saved)
    } catch (err) {
      onError(defaultErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  // Inline: wrapping flex rows, as before. Dialog: a one-column-on-phone grid, where the long
  // fields carry `gridColumn: '1 / -1'` (`wide`).
  const wide = dialog ? FORM_GRID_FULL_ROW : undefined
  function fieldRow(children: ReactNode, columns = 2) {
    return dialog ? (
      <FormGrid columns={columns}>{children}</FormGrid>
    ) : (
      <Stack direction="row" sx={{ gap: 2, alignItems: 'flex-start', flexWrap: 'wrap' }}>
        {children}
      </Stack>
    )
  }

  const trade = form.mode === 'trade'
  const description = (
    <TransferDescriptionField
      form={form}
      patch={patch}
      wide={wide}
      inputRef={trade ? firstInputRef : undefined}
      autoFocus={trade && autoFocusFirstField}
      // Trade confirmations are neither suggested nor offered suggestions.
      suggestions={trade ? undefined : suggestions}
      caption={caption}
      onPickSuggestion={applySuggestion}
    />
  )
  const notes = (
    <NotesField
      collapsible={collapseNotes}
      label={t('transfers:form.additionalNotesLabel')}
      value={form.additionalNotes}
      onChange={(additionalNotes) => patch({ additionalNotes })}
      sx={wide}
    />
  )

  const body = (
    <>
      <ToggleButtonGroup
        value={form.mode}
        exclusive
        size="small"
        onChange={(_, value: FormMode | null) => value && setMode(value)}
        sx={{ mb: 2 }}
        aria-label={t('transfers:form.transferTypeAria')}
      >
        <ToggleButton value="plain">{t('transfers:form.plainTransferOption')}</ToggleButton>
        <ToggleButton value="trade">{t('transfers:form.tradeConfirmationOption')}</ToggleButton>
      </ToggleButtonGroup>

      {form.mode === 'plain' ? (
        fieldRow(
          <>
            <PlainAmountField
              form={form}
              patch={patch}
              inputRef={firstInputRef}
              autoFocus={autoFocusFirstField}
            />
            {description}
            <TransferDateField form={form} patch={patch} />
            <PlainTransferFields form={form} patch={patch} cashOptions={cashOptions} />
            {notes}
          </>,
        )
      ) : (
        <>
          {fieldRow(
            <>
              <TradeAccountFields
                form={form}
                patch={patch}
                cashOptions={cashOptions}
                investmentAccounts={investmentAccounts}
                onInvestmentAccountChange={setInvestmentAccountId}
              />
              <TransferDateField form={form} patch={patch} />
              <TradeTaxesField form={form} patch={patch} />
              {description}
            </>,
          )}
          <TradeLinesFields
            form={form}
            holdings={holdings}
            products={products}
            lineActions={lineActions}
          />
          <Box sx={{ mt: 1 }}>{notes}</Box>
        </>
      )}
    </>
  )

  const settlement = trade && <TradeSettlementStrip form={form} accounts={accounts} />

  const cancelButton =
    editing || onCancel ? (
      <Button onClick={onCancel} disabled={saving}>
        {t('common:actions.cancel')}
      </Button>
    ) : null
  const submitButton = (
    <Button variant="contained" disabled={saving || !formValid} onClick={() => void handleSubmit()}>
      {editing ? t('transfers:form.saveChanges') : t('common:actions.add')}
    </Button>
  )

  if (dialog) {
    const canAddAnother = onAddAnother !== undefined && !editing && form.mode === 'plain'
    return (
      <FormDialogPane
        onSubmit={() => void handleSubmit()}
        canSubmit={formValid}
        busy={saving}
        submitLabel={editing ? t('transfers:form.saveChanges') : t('common:actions.add')}
        onCancel={() => onCancel?.()}
        aboveActions={settlement}
        extraActions={
          canAddAnother && (
            <Button disabled={saving || !formValid} onClick={() => void handleSubmit(true)}>
              {t('common:actions.addAndNew')}
            </Button>
          )
        }
      >
        {banner}
        {body}
      </FormDialogPane>
    )
  }

  return (
    <Box>
      {body}
      {settlement}

      <Stack direction="row" sx={{ mt: 2, gap: 2 }}>
        {submitButton}
        {cancelButton}
      </Stack>
    </Box>
  )
}
