import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Account } from '../../../api/accounts/accounts'
import type { Transfer, TransferDescriptionSuggestion } from '../../../api/transfers/transfers'
import type { DescriptionSuggestion } from '../../../utils/descriptionSuggestions'
import type { TradeSide } from '../lib/tradeMath'
import {
  applyTransferSuggestion,
  transferSuggestionFills,
  appendLine,
  changeInvestmentAccount,
  changeLineSide,
  initialChosen,
  initialFormState,
  pickerAccounts,
  removeLine,
  switchMode,
  updateLine,
  type FormMode,
  type FormState,
  type LineState,
  type TransferField,
  type TransferCarry,
  type TransferFormPreset,
} from '../lib/transferFormState'

/** What the trade lines section can do to the form's lines. */
export interface LineActions {
  update: (key: number, changes: Partial<LineState>) => void
  changeSide: (line: LineState, side: TradeSide) => void
  add: () => void
  remove: (key: number) => void
}

/**
 * The transfer form's state: starts from the edited transfer, the preset or a blank form, and
 * exposes the transitions of `transferFormState` bound to it (field patch, mode switch, investment
 * account change, line add/update/remove with their stable keys), and the fields the user chose.
 */
export function useTransferForm(
  accounts: Account[],
  editing: Transfer | null,
  preset: TransferFormPreset | null,
  carry: TransferCarry | null = null,
) {
  const { t } = useTranslation(['transfers'])
  const [form, setForm] = useState(() => initialFormState(editing, preset, accounts, t, carry))
  const [nextLineKey, setNextLineKey] = useState(form.lines.length)
  const [chosen, setChosen] = useState(() => initialChosen(form, editing, carry))

  /** A change by the user: its fields count as chosen from now on (F042). */
  function patch(changes: Partial<FormState>) {
    setForm((prev) => ({ ...prev, ...changes }))
    record(Object.keys(changes) as TransferField[])
  }

  function record(fields: TransferField[]) {
    setChosen((prev) => new Set([...prev, ...fields]))
  }

  function setMode(mode: FormMode) {
    const { investmentAccounts } = pickerAccounts(accounts)
    setForm((prev) =>
      switchMode(
        prev,
        mode,
        investmentAccounts.map((a) => a.id),
      ),
    )
  }

  /** A picked description suggestion (F042): records nothing, so a later pick may replace it. */
  function applySuggestion(suggestion: DescriptionSuggestion<TransferDescriptionSuggestion>) {
    const offered = pickerAccounts(accounts).cashOptions.map((a) => a.id)
    setForm((prev) => applyTransferSuggestion(prev, chosen, suggestion, offered))
  }

  function suggestionFills(row: TransferDescriptionSuggestion) {
    const offered = pickerAccounts(accounts).cashOptions.map((a) => a.id)
    return transferSuggestionFills(form, chosen, row, offered)
  }

  function setInvestmentAccountId(investmentAccountId: string) {
    setForm((prev) => changeInvestmentAccount(prev, investmentAccountId))
    record(['investmentAccountId'])
  }

  function patchLines(change: (lines: LineState[]) => LineState[]) {
    setForm((prev) => ({ ...prev, lines: change(prev.lines) }))
  }

  const lineActions: LineActions = {
    update: (key, changes) => patchLines((lines) => updateLine(lines, key, changes)),
    changeSide: (line, side) =>
      patchLines((lines) => updateLine(lines, line.key, changeLineSide(line, side))),
    add: () => {
      patchLines((lines) => appendLine(lines, nextLineKey))
      setNextLineKey((n) => n + 1)
    },
    remove: (key) => patchLines((lines) => removeLine(lines, key)),
  }

  return {
    form,
    chosen,
    patch,
    applySuggestion,
    suggestionFills,
    setMode,
    setInvestmentAccountId,
    lineActions,
  }
}
