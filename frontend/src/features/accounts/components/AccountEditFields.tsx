import type { KeyboardEventHandler } from 'react'
import { useTranslation } from 'react-i18next'
import { TextField } from '@mui/material'
import { InstitutionSelect } from '../../institutions/InstitutionSelect'

interface AccountNameFieldProps {
  value: string
  onChange: (name: string) => void
  onKeyDown?: KeyboardEventHandler<HTMLDivElement>
  autoFocus?: boolean
}

/** The name input of an account edit. */
export function AccountNameField({ value, onChange, onKeyDown, autoFocus }: AccountNameFieldProps) {
  const { t } = useTranslation()
  return (
    <TextField
      size="small"
      label={t('actions.name')}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      autoFocus={autoFocus}
      onKeyDown={onKeyDown}
    />
  )
}

interface AccountEditFieldsProps {
  name: string
  institutionId: string | undefined
  onNameChange: (name: string) => void
  onInstitutionChange: (institutionId: string) => void
  onSubmit: () => void
}

/**
 * The account edit inputs of the edit dialog: name and institution. The parent supplies the layout
 * (`FormGrid`) and buttons; Enter in the name field submits.
 */
export function AccountEditFields({
  name,
  institutionId,
  onNameChange,
  onInstitutionChange,
  onSubmit,
}: AccountEditFieldsProps) {
  return (
    <>
      <AccountNameField
        value={name}
        onChange={onNameChange}
        onKeyDown={(e) => {
          if (e.key === 'Enter') onSubmit()
        }}
      />
      <InstitutionSelect value={institutionId} onChange={onInstitutionChange} fullWidth />
    </>
  )
}
