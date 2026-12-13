import { useTranslation } from 'react-i18next'
import { TextField } from '@mui/material'
import { InstitutionSelect } from '../../institutions/InstitutionSelect'

interface AccountNameFieldProps {
  value: string
  onChange: (name: string) => void
  autoFocus?: boolean
  required?: boolean
}

/** The name input of an account edit. */
export function AccountNameField({ value, onChange, autoFocus, required }: AccountNameFieldProps) {
  const { t } = useTranslation()
  return (
    <TextField
      size="small"
      label={t('actions.name')}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      autoFocus={autoFocus}
      required={required}
    />
  )
}

interface AccountEditFieldsProps {
  name: string
  institutionId: string | undefined
  onNameChange: (name: string) => void
  onInstitutionChange: (institutionId: string) => void
}

/**
 * The account edit inputs of the edit dialog: name and institution. The parent supplies the layout
 * (`FormGrid`) and the form, so Enter in the name field submits it.
 */
export function AccountEditFields({
  name,
  institutionId,
  onNameChange,
  onInstitutionChange,
}: AccountEditFieldsProps) {
  return (
    <>
      <AccountNameField value={name} onChange={onNameChange} required autoFocus />
      <InstitutionSelect value={institutionId} onChange={onInstitutionChange} required fullWidth />
    </>
  )
}
