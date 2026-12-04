import type { TransactionDescriptionSuggestion } from '../../api/transactions/transactions'
import type { DescriptionSuggestion } from '../../utils/descriptionSuggestions'

export interface RecurringTemplateCreateForm {
  categoryId: string
  accountId: string
  description: string
  amount: string
  dayOfMonth: string
  /** F042: the fields the user changed; a suggestion pick replaces only the others. */
  chosen: readonly RecurringTemplateField[]
}

export type RecurringTemplateField = Exclude<keyof RecurringTemplateCreateForm, 'chosen'>

/** The add dialog's draft, also what `useAddDialog` resets to: nothing typed, nothing chosen. */
export const EMPTY_RECURRING_TEMPLATE_CREATE_FORM: RecurringTemplateCreateForm = {
  categoryId: '',
  accountId: '',
  description: '',
  amount: '',
  dayOfMonth: '1',
  chosen: [],
}

/** A change by the user: its fields count as chosen until the dialog closes (F042). */
export function patchRecurringTemplateForm(
  form: RecurringTemplateCreateForm,
  patch: Partial<Record<RecurringTemplateField, string>>,
): RecurringTemplateCreateForm {
  const fields = Object.keys(patch) as RecurringTemplateField[]
  return { ...form, ...patch, chosen: [...new Set([...form.chosen, ...fields])] }
}

/** What the create form offers: categories without fuel or dividend, accounts without investment. */
export interface RecurringTemplateOffer {
  categoryIds: string[]
  accountIds: string[]
}

/**
 * A picked transaction description (F042, spec "Fill rules"): the description, then category and
 * account, each only when it is empty or not chosen and only with a value the form offers.
 * Amount and day of month are never filled. Records nothing as chosen.
 */
export function applyRecurringTemplateSuggestion(
  form: RecurringTemplateCreateForm,
  { description, row }: DescriptionSuggestion<TransactionDescriptionSuggestion>,
  offer: RecurringTemplateOffer,
): RecurringTemplateCreateForm {
  const fill = (field: 'categoryId' | 'accountId', value: string, offered: string[]) =>
    (form[field] === '' || !form.chosen.includes(field)) && offered.includes(value)
      ? value
      : form[field]
  return {
    ...form,
    description,
    categoryId: fill('categoryId', row.categoryId, offer.categoryIds),
    accountId: fill('accountId', row.accountId, offer.accountIds),
  }
}

/** A recurring template's amount/day-of-month cap edit is valid once the amount is positive and the
 * day of month is within a real month's range (F007 spec). */
export function isRecurringTemplateEditValid(amount: string, dayOfMonth: string): boolean {
  return Number(amount) > 0 && Number(dayOfMonth) >= 1 && Number(dayOfMonth) <= 31
}
