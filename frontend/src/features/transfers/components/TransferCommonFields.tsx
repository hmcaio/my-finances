import type { Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { TextField } from '@mui/material'
import type { TransferDescriptionSuggestion } from '../../../api/transfers/transfers'
import { DescriptionAutocomplete } from '../../../components/inputs/DescriptionAutocomplete'
import type { DescriptionSuggestion } from '../../../utils/descriptionSuggestions'
import type { FormState } from '../lib/transferFormState'

interface TransferCommonFieldsProps {
  form: FormState
  patch: (changes: Partial<FormState>) => void
  /** Dialog mode: the long fields span the whole `FormGrid` row (`gridColumn: '1 / -1'`). */
  wide?: { gridColumn: string }
  /** The description input, for an explicit `focus()` (F040: after "Add and new"). */
  descriptionInputRef?: Ref<HTMLInputElement>
  /** Focuses the description when the form mounts: the first field a user must fill. */
  autoFocusDescription?: boolean
  /** F042: the description suggestions (plain mode only); `undefined` shows no list. */
  suggestions?: TransferDescriptionSuggestion[]
  /** F042: an account's name, for a suggestion's "From, To" line. */
  accountName: (id: string) => string
  /** F042: a picked suggestion. */
  onPickSuggestion: (suggestion: DescriptionSuggestion<TransferDescriptionSuggestion>) => void
}

/** The date, description and notes every transfer has, in either mode; the description suggests
 * earlier plain transfers (F042) when given `suggestions`. */
export function TransferCommonFields({
  form,
  patch,
  wide,
  descriptionInputRef,
  autoFocusDescription,
  suggestions,
  accountName,
  onPickSuggestion,
}: TransferCommonFieldsProps) {
  const { t } = useTranslation(['transfers'])
  return (
    <>
      <TextField
        label={t('transfers:form.dateLabel')}
        type="date"
        size="small"
        required
        value={form.date}
        onChange={(e) => patch({ date: e.target.value })}
        slotProps={{ inputLabel: { shrink: true } }}
      />
      <DescriptionAutocomplete
        label={t('transfers:form.descriptionLabel')}
        required
        autoFocus={autoFocusDescription}
        inputRef={descriptionInputRef}
        value={form.description}
        onChange={(description) => patch({ description })}
        rows={suggestions}
        secondaryText={(row) =>
          `${accountName(row.fromAccountId)}, ${accountName(row.toAccountId)}`
        }
        onPick={onPickSuggestion}
        sx={wide}
      />
      <TextField
        label={t('transfers:form.additionalNotesLabel')}
        size="small"
        value={form.additionalNotes}
        onChange={(e) => patch({ additionalNotes: e.target.value })}
        slotProps={{ htmlInput: { maxLength: 500 } }}
        sx={wide}
      />
    </>
  )
}
