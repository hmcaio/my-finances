import type { Category, CategoryType } from '../../../api/categories/categories'
import type {
  Transaction,
  TransactionDescriptionSuggestion,
} from '../../../api/transactions/transactions'
import type { DescriptionSuggestion } from '../../../utils/descriptionSuggestions'
import {
  EMPTY_FUEL_FIELDS,
  emptyTransactionForm,
  formFromTransaction,
  type TransactionFormValues,
} from '../../transactions/transactionForm'
import type { TransferCarry } from '../../transfers/lib/transferFormState'
import { FUEL_TYPES } from '../../../utils/fuelType'

/**
 * Pure state of the New entry dialog (F040, PRD S6.16): which kind of entry is being typed, the
 * transaction draft Expense and Income share, the seed of the transfer form, and the date and
 * account that travel between them. No React in here, so every carry rule is unit-tested without
 * rendering (`useEntryDraft` binds it to state).
 */

export type EntryType = 'EXPENSE' | 'INCOME' | 'TRANSFER'

/** The two fields every kind of entry has and a switch of type keeps. */
export interface EntryCarry {
  date: string
  accountId: string
  /** Whether the user chose the account (F042): a suggestion pick never replaces it then. */
  accountChosen: boolean
}

type TransactionField = keyof TransactionFormValues

export interface EntryDraft {
  type: EntryType
  /** One draft for Expense and Income: they differ only by the categories offered. */
  transaction: TransactionFormValues
  /**
   * The transaction fields the user chose (F042): changed through `patchTransaction`, every field
   * when editing, the category when preset. A suggestion pick replaces only the others.
   */
  chosen: ReadonlySet<TransactionField>
  /** The date and account last seen in whichever form is on screen. */
  carry: EntryCarry
  /** What the transfer form starts from; `key` changes whenever it must be remounted from it. */
  transfer: { seed: TransferCarry; key: number }
}

/** The `Category.type` an entry type offers, or `null` for a transfer (no category). */
export function categoryTypeOf(type: EntryType): CategoryType | null {
  return type === 'EXPENSE' ? 'EXPENSE' : type === 'INCOME' ? 'INCOME' : null
}

export function initialEntryDraft(
  type: EntryType,
  presetCategoryId?: string,
  editing?: Transaction,
): EntryDraft {
  const transaction = editing
    ? formFromTransaction(editing)
    : emptyTransactionForm(presetCategoryId ?? '')
  const chosen = new Set<TransactionField>(
    editing
      ? (Object.keys(transaction) as TransactionField[])
      : presetCategoryId
        ? ['categoryId']
        : [],
  )
  const accountChosen = chosen.has('accountId')
  return {
    type,
    transaction,
    chosen,
    carry: { date: transaction.date, accountId: transaction.accountId, accountChosen },
    transfer: {
      seed: {
        date: transaction.date,
        fromAccountId: transaction.accountId,
        toAccountId: '',
        fromAccountChosen: accountChosen,
      },
      key: 0,
    },
  }
}

/** Drops the category (and the fuel details that only make sense under it) when it is of the other
 * type than `type` offers. A category not found in `categories` (not loaded yet) is left alone. */
function clearMismatchedCategory(
  form: TransactionFormValues,
  type: EntryType,
  categories: Category[] | undefined,
): TransactionFormValues {
  const wanted = categoryTypeOf(type)
  const category = categories?.find((c) => c.id === form.categoryId)
  if (!wanted || !category || category.type === wanted) return form
  return { ...form, categoryId: '', ...EMPTY_FUEL_FIELDS }
}

/**
 * Switches the kind of entry. Date and account always travel: a transaction's account becomes the
 * transfer's From (the transfer form is reseeded and remounted), and the transfer's From becomes
 * the transaction's account. Expense and Income share the rest of the draft, minus a category of
 * the other type.
 */
export function switchEntryType(
  draft: EntryDraft,
  type: EntryType,
  categories: Category[] | undefined,
): EntryDraft {
  if (type === draft.type) return draft
  const { carry } = draft
  if (type === 'TRANSFER') {
    return {
      ...draft,
      type,
      transfer: {
        seed: {
          date: carry.date,
          fromAccountId: carry.accountId,
          toAccountId: '',
          fromAccountChosen: carry.accountChosen,
        },
        key: draft.transfer.key + 1,
      },
    }
  }
  const transaction = clearMismatchedCategory(
    { ...draft.transaction, date: carry.date, accountId: carry.accountId },
    type,
    categories,
  )
  const chosen = new Set(draft.chosen)
  if (carry.accountChosen) chosen.add('accountId')
  else chosen.delete('accountId')
  return { ...draft, type, transaction, chosen }
}

export function patchTransaction(
  draft: EntryDraft,
  patch: Partial<TransactionFormValues>,
): EntryDraft {
  const transaction = { ...draft.transaction, ...patch }
  const chosen = new Set([...draft.chosen, ...(Object.keys(patch) as TransactionField[])])
  return { ...draft, transaction, chosen, carry: carryOf(transaction, chosen) }
}

function carryOf(form: TransactionFormValues, chosen: ReadonlySet<TransactionField>): EntryCarry {
  return { date: form.date, accountId: form.accountId, accountChosen: chosen.has('accountId') }
}

/** What the transaction form offers, so a pick fills only values it could show (F042). */
export interface TransactionOffer {
  /** The category options (of the entry type). */
  categories: Category[]
  /** Open, non-investment accounts. */
  accountIds: string[]
  paymentMethodIds: string[]
  vehicleIds: string[]
}

type FilledField = 'categoryId' | 'accountId' | 'paymentMethodId' | 'vehicleId' | 'fuelType'

/**
 * The fields a pick of `row` fills (F042, spec "Fill rules"): category, account and payment
 * method, plus vehicle and fuel type when the resulting category is the fuel category and the row
 * is of it. A field is replaced only when it is empty or the user did not choose it, and only with
 * a value the form offers. Also what the suggestion's caption names (F045).
 */
export function transactionSuggestionFills(
  draft: EntryDraft,
  row: TransactionDescriptionSuggestion,
  offer: TransactionOffer,
): Partial<Pick<TransactionFormValues, FilledField>> {
  const form = draft.transaction
  const replaceable = (field: TransactionField) => form[field] === '' || !draft.chosen.has(field)
  const fill = (
    field: FilledField,
    value: string | null | undefined,
    offered: readonly (string | undefined)[],
  ) => (value && replaceable(field) && offered.includes(value) ? { [field]: value } : {})

  const fills = {
    ...fill(
      'categoryId',
      row.categoryId,
      offer.categories.map((c) => c.id),
    ),
    ...fill('accountId', row.accountId, offer.accountIds),
    ...fill('paymentMethodId', row.paymentMethodId, offer.paymentMethodIds),
  }
  const categoryId = { ...form, ...fills }.categoryId
  const isFuel = offer.categories.find((c) => c.id === categoryId)?.fuelCategory ?? false
  if (!isFuel || row.categoryId !== categoryId) return fills
  return {
    ...fills,
    ...fill('vehicleId', row.vehicleId, offer.vehicleIds),
    ...fill('fuelType', row.fuelType, FUEL_TYPES),
  }
}

/**
 * A picked description suggestion (F042): the description and {@link transactionSuggestionFills}.
 * A resulting non-fuel category clears the fuel fields, as choosing it by hand does. Records
 * nothing as chosen: a later pick may replace it all.
 */
export function applyTransactionSuggestion(
  draft: EntryDraft,
  { description, row }: DescriptionSuggestion<TransactionDescriptionSuggestion>,
  offer: TransactionOffer,
): EntryDraft {
  let next: TransactionFormValues = {
    ...draft.transaction,
    description,
    ...transactionSuggestionFills(draft, row, offer),
  }
  const isFuel = offer.categories.find((c) => c.id === next.categoryId)?.fuelCategory ?? false
  if (!isFuel) next = { ...next, ...EMPTY_FUEL_FIELDS }
  return { ...draft, transaction: next, carry: carryOf(next, draft.chosen) }
}

/** The transfer form reports its current date and From account, so a later switch carries them. */
export function reportCarry(draft: EntryDraft, carry: EntryCarry): EntryDraft {
  const { date, accountId, accountChosen } = draft.carry
  if (
    date === carry.date &&
    accountId === carry.accountId &&
    accountChosen === carry.accountChosen
  ) {
    return draft
  }
  return { ...draft, carry }
}

/**
 * After "Add and new" on a transaction: date, account and payment method stay; amount,
 * description, notes and category are cleared. A fuel fill-up keeps its category, vehicle and fuel
 * type (the vehicle fields only make sense under it) and clears liters, price, km and odometer.
 */
export function transactionAdded(
  draft: EntryDraft,
  categories: Category[] | undefined,
): EntryDraft {
  const saved = draft.transaction
  const isFuel = categories?.find((c) => c.id === saved.categoryId)?.fuelCategory ?? false
  const next: TransactionFormValues = {
    ...emptyTransactionForm(),
    date: saved.date,
    accountId: saved.accountId,
    paymentMethodId: saved.paymentMethodId,
    ...(isFuel
      ? { categoryId: saved.categoryId, vehicleId: saved.vehicleId, fuelType: saved.fuelType }
      : {}),
  }
  // What stays is carried over, not chosen: a suggestion pick may replace it (F042).
  const chosen = new Set<TransactionField>()
  return { ...draft, transaction: next, chosen, carry: carryOf(next, chosen) }
}

/** After "Add and new" on a plain transfer: the form restarts from its date, From and To, which
 * count as carried over, not chosen (F042). */
export function transferAdded(draft: EntryDraft, saved: TransferCarry): EntryDraft {
  return {
    ...draft,
    carry: { date: saved.date, accountId: saved.fromAccountId, accountChosen: false },
    transfer: { seed: saved, key: draft.transfer.key + 1 },
  }
}
