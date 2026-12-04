import type { Dispatch, SetStateAction } from 'react'
import { useTranslation } from 'react-i18next'
import { MenuItem, Select, TextField } from '@mui/material'
import type { Account } from '../../api/accounts/accounts'
import type { Category } from '../../api/categories/categories'
import { useTransactionDescriptionSuggestions } from '../../api/transactions/transactionsQueries'
import { DescriptionAutocomplete } from '../../components/inputs/DescriptionAutocomplete'
import { translateSeedName } from '../../i18n/seedNames'
import {
  applyRecurringTemplateSuggestion,
  patchRecurringTemplateForm,
  type RecurringTemplateCreateForm,
  type RecurringTemplateField,
  type RecurringTemplateOffer,
} from './recurringTemplateEdit'
import { FORM_GRID_FULL_ROW } from '../../components/layout/layoutSx'

interface Props {
  form: RecurringTemplateCreateForm
  setForm: Dispatch<SetStateAction<RecurringTemplateCreateForm>>
  /** Already narrowed to what a template may use (no fuel category). */
  categories: Category[]
  /** Already narrowed to what a template may use (no investment account). */
  accounts: Account[]
}

/**
 * The create dialog's fields (the dialog shell and its grid come from `AddFormDialog`). The
 * description comes first and suggests transaction descriptions (F042): a pick fills category and
 * account.
 */
export function RecurringTemplateCreateFields({ form, setForm, categories, accounts }: Props) {
  const { t } = useTranslation(['recurringTemplates', 'common'])
  const suggestions = useTransactionDescriptionSuggestions().data
  const offer: RecurringTemplateOffer = {
    categoryIds: categories.map((c) => c.id),
    accountIds: accounts.map((a) => a.id),
  }
  const categoryName = (id: string) => {
    const category = categories.find((c) => c.id === id)
    return category ? translateSeedName('categories', category.name, t) : ''
  }
  const patch = (field: RecurringTemplateField, value: string) =>
    setForm((prev) => patchRecurringTemplateForm(prev, { [field]: value }))

  return (
    <>
      <DescriptionAutocomplete
        label={t('recurringTemplates:descriptionLabel')}
        required
        autoFocus
        value={form.description}
        onChange={(description) => patch('description', description)}
        rows={suggestions}
        isValid={(row) => offer.categoryIds.includes(row.categoryId)}
        isPreferred={(row) => row.categoryId === form.categoryId}
        secondaryText={(row) => categoryName(row.categoryId)}
        onPick={(suggestion) =>
          setForm((prev) => applyRecurringTemplateSuggestion(prev, suggestion, offer))
        }
        sx={FORM_GRID_FULL_ROW}
      />
      <Select
        size="small"
        displayEmpty
        required
        value={form.categoryId}
        onChange={(e) => patch('categoryId', e.target.value)}
        aria-label={t('recurringTemplates:categoryLabel')}
      >
        <MenuItem value="" disabled>
          {`${t('recurringTemplates:categoryLabel')} *`}
        </MenuItem>
        {categories.map((c) => (
          <MenuItem key={c.id} value={c.id}>
            {translateSeedName('categories', c.name, t)}
          </MenuItem>
        ))}
      </Select>
      <Select
        size="small"
        displayEmpty
        required
        value={form.accountId}
        onChange={(e) => patch('accountId', e.target.value)}
        aria-label={t('recurringTemplates:accountLabel')}
      >
        <MenuItem value="" disabled>
          {`${t('recurringTemplates:accountLabel')} *`}
        </MenuItem>
        {accounts.map((a) => (
          <MenuItem key={a.id} value={a.id}>
            {a.name}
          </MenuItem>
        ))}
      </Select>
      <TextField
        label={t('recurringTemplates:amountLabel')}
        type="number"
        size="small"
        required
        value={form.amount}
        onChange={(e) => patch('amount', e.target.value)}
        slotProps={{ htmlInput: { step: '0.01', min: '0.01' } }}
      />
      <TextField
        label={t('recurringTemplates:dayOfMonthLabel')}
        type="number"
        size="small"
        required
        value={form.dayOfMonth}
        onChange={(e) => patch('dayOfMonth', e.target.value)}
        slotProps={{ htmlInput: { min: 1, max: 31 } }}
      />
    </>
  )
}
