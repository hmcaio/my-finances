import type { Ref } from 'react'
import { useTranslation } from 'react-i18next'
import type { TransferDescriptionSuggestion } from '../../../api/transfers/transfers'
import { DescriptionAutocomplete } from '../../../components/inputs/DescriptionAutocomplete'
import type { DescriptionSuggestion } from '../../../utils/descriptionSuggestions'
import type { FormState } from '../lib/transferFormState'
import { DateField } from '../../../components/inputs/DateField'

interface TransferFieldProps {
  form: FormState
  patch: (changes: Partial<FormState>) => void
}

export function TransferDateField({ form, patch }: TransferFieldProps) {
  const { t } = useTranslation(['transfers'])
  return (
    <DateField
      label={t('transfers:form.dateLabel')}
      size="small"
      required
      value={form.date}
      onChange={(date) => patch({ date })}
    />
  )
}

interface TransferDescriptionFieldProps extends TransferFieldProps {
  /** Dialog mode: spans the whole `FormGrid` row (`gridColumn: '1 / -1'`). */
  wide?: { gridColumn: string }
  /** The input, for an explicit `focus()`. */
  inputRef?: Ref<HTMLInputElement>
  autoFocus?: boolean
  /** F042: the description suggestions (plain mode only); `undefined` shows no list. */
  suggestions?: TransferDescriptionSuggestion[]
  /** The suggestion's second line: what picking it fills (F045). */
  caption: (row: TransferDescriptionSuggestion) => string
  /** F042: a picked suggestion. */
  onPickSuggestion: (suggestion: DescriptionSuggestion<TransferDescriptionSuggestion>) => void
}

/** The description, suggesting earlier plain transfers (F042) when given `suggestions`. */
export function TransferDescriptionField({
  form,
  patch,
  wide,
  inputRef,
  autoFocus,
  suggestions,
  caption,
  onPickSuggestion,
}: TransferDescriptionFieldProps) {
  const { t } = useTranslation(['transfers'])
  return (
    <DescriptionAutocomplete
      label={t('transfers:form.descriptionLabel')}
      required
      autoFocus={autoFocus}
      inputRef={inputRef}
      value={form.description}
      onChange={(description) => patch({ description })}
      rows={suggestions}
      secondaryText={caption}
      onPick={onPickSuggestion}
      sx={wide}
    />
  )
}
