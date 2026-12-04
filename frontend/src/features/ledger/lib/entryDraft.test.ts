import { describe, expect, it } from 'vitest'
import type { Category } from '../../../api/categories/categories'
import type { TransactionDescriptionSuggestion } from '../../../api/transactions/transactions'
import {
  seedCategories,
  seedFuelCategory,
  seedGroceriesCategory,
} from '../../../mocks/handlers/categories'
import { seedGroceriesTransaction } from '../../../mocks/handlers/transactions'
import type { DescriptionSuggestion } from '../../../utils/descriptionSuggestions'
import {
  applyTransactionSuggestion,
  initialEntryDraft,
  patchTransaction,
  reportCarry,
  switchEntryType,
  transactionAdded,
  type EntryDraft,
  type TransactionOffer,
} from './entryDraft'

const categories: Category[] = [...seedCategories, seedFuelCategory]
const OTHER_EXPENSE = seedCategories.find((c) => c.name === 'Other Expense')!

/** What an Expense form offers: open non-investment accounts, every payment method and vehicle. */
const offer: TransactionOffer = {
  categories: categories.filter((c) => c.type === 'EXPENSE'),
  accountIds: ['acct-1', 'acct-3'],
  paymentMethodIds: ['pm-1', 'pm-2'],
  vehicleIds: ['veh-1', 'veh-2'],
}

function pick(
  row: Partial<TransactionDescriptionSuggestion>,
  description = 'Bakery',
): DescriptionSuggestion<TransactionDescriptionSuggestion> {
  return {
    description,
    row: {
      description,
      categoryId: seedGroceriesCategory.id,
      accountId: 'acct-3',
      paymentMethodId: 'pm-2',
      vehicleId: null,
      fuelType: null,
      ...row,
    },
  }
}

const fresh = () => initialEntryDraft('EXPENSE')
const apply = (draft: EntryDraft, suggestion = pick({})) =>
  applyTransactionSuggestion(draft, suggestion, offer).transaction

describe('applyTransactionSuggestion', () => {
  it('fills description, category, account and payment method, never amount, date or notes', () => {
    const draft = patchTransaction(fresh(), { amount: '', additionalNotes: 'kept' })

    const form = apply(draft)

    expect(form).toMatchObject({
      description: 'Bakery',
      categoryId: seedGroceriesCategory.id,
      accountId: 'acct-3',
      paymentMethodId: 'pm-2',
      amount: '',
      additionalNotes: 'kept',
      date: draft.transaction.date,
    })
  })

  it('keeps a field the user chose and fills the others', () => {
    const draft = patchTransaction(fresh(), { accountId: 'acct-1' })

    const form = apply(draft)

    expect(form.accountId).toBe('acct-1')
    expect(form.paymentMethodId).toBe('pm-2')
  })

  it('treats a chosen field the user emptied again as replaceable', () => {
    const draft = patchTransaction(patchTransaction(fresh(), { accountId: 'acct-1' }), {
      accountId: '',
    })

    expect(apply(draft).accountId).toBe('acct-3')
  })

  it('replaces what an earlier pick filled', () => {
    const first = applyTransactionSuggestion(fresh(), pick({}), offer)

    const form = apply(first, pick({ accountId: 'acct-1', paymentMethodId: 'pm-1' }, 'Bus'))

    expect(form).toMatchObject({ description: 'Bus', accountId: 'acct-1', paymentMethodId: 'pm-1' })
  })

  it('counts a preset category (the Fuel page) as chosen', () => {
    const draft = initialEntryDraft('EXPENSE', seedFuelCategory.id)

    const form = apply(draft, pick({ categoryId: OTHER_EXPENSE.id }))

    expect(form.categoryId).toBe(seedFuelCategory.id)
    expect(form.accountId).toBe('acct-3')
  })

  it('replaces the account "Add and new" carried over', () => {
    const chosen = patchTransaction(fresh(), {
      accountId: 'acct-1',
      paymentMethodId: 'pm-1',
      categoryId: seedGroceriesCategory.id,
    })
    const next = transactionAdded(chosen, categories)
    expect(next.transaction.accountId).toBe('acct-1')

    expect(apply(next)).toMatchObject({ accountId: 'acct-3', paymentMethodId: 'pm-2' })
  })

  it('keeps every field but the description in edit mode', () => {
    const draft = initialEntryDraft('EXPENSE', undefined, seedGroceriesTransaction)

    const form = apply(draft, pick({ categoryId: OTHER_EXPENSE.id, accountId: 'acct-3' }))

    expect(form).toEqual({ ...draft.transaction, description: 'Bakery' })
  })

  it('fills vehicle and fuel type from a fuel purchase, leaving liters and price empty', () => {
    const form = apply(
      fresh(),
      pick({ categoryId: seedFuelCategory.id, vehicleId: 'veh-2', fuelType: 'ETANOL' }),
    )

    expect(form).toMatchObject({
      categoryId: seedFuelCategory.id,
      vehicleId: 'veh-2',
      fuelType: 'ETANOL',
      liters: '',
      pricePerLiter: '',
      kmSinceLastFill: '',
      odometer: '',
    })
  })

  it('fills no vehicle when the chosen fuel category is kept but the row is of another category', () => {
    const draft = patchTransaction(fresh(), { categoryId: seedFuelCategory.id })

    const form = apply(draft, pick({ categoryId: OTHER_EXPENSE.id }))

    expect(form).toMatchObject({ categoryId: seedFuelCategory.id, vehicleId: '', fuelType: '' })
  })

  it('keeps a vehicle the user chose', () => {
    const draft = patchTransaction(fresh(), { vehicleId: 'veh-1' })

    const form = apply(
      draft,
      pick({ categoryId: seedFuelCategory.id, vehicleId: 'veh-2', fuelType: 'GASOLINA' }),
    )

    expect(form).toMatchObject({ vehicleId: 'veh-1', fuelType: 'GASOLINA' })
  })

  it('clears the fuel fields when the resulting category is not the fuel category', () => {
    const fuel = patchTransaction(fresh(), {
      categoryId: seedFuelCategory.id,
      vehicleId: 'veh-1',
      fuelType: 'ETANOL',
      liters: '30',
    })
    const next = transactionAdded(fuel, categories)

    const form = apply(next, pick({ categoryId: seedGroceriesCategory.id }))

    expect(form).toMatchObject({
      categoryId: seedGroceriesCategory.id,
      vehicleId: '',
      fuelType: '',
      liters: '',
    })
  })

  it('skips a value the form does not offer (a closed account, a category of the other type)', () => {
    const draft = patchTransaction(fresh(), { accountId: '' })

    const form = apply(draft, pick({ accountId: 'acct-2', categoryId: 'cat-2' }))

    expect(form.accountId).toBe('')
    expect(form.categoryId).toBe('')
    expect(form.paymentMethodId).toBe('pm-2')
  })
})

describe('whether the account was chosen travels on the type toggle', () => {
  it('stays chosen from Expense to Income', () => {
    const draft = switchEntryType(
      patchTransaction(fresh(), { accountId: 'acct-1' }),
      'INCOME',
      categories,
    )

    expect(apply(draft).accountId).toBe('acct-1')
  })

  it('goes to the transfer seed with the account', () => {
    const chosen = switchEntryType(
      patchTransaction(fresh(), { accountId: 'acct-1' }),
      'TRANSFER',
      categories,
    )
    const notChosen = switchEntryType(fresh(), 'TRANSFER', categories)

    expect(chosen.transfer.seed.fromAccountChosen).toBe(true)
    expect(notChosen.transfer.seed.fromAccountChosen).toBe(false)
  })

  it('comes back from the transfer form with what it reported', () => {
    const onTransfer = switchEntryType(fresh(), 'TRANSFER', categories)
    const chosenThere = reportCarry(onTransfer, {
      date: '2026-02-03',
      accountId: 'acct-1',
      accountChosen: true,
    })
    const notChosenThere = reportCarry(onTransfer, {
      date: '2026-02-03',
      accountId: 'acct-1',
      accountChosen: false,
    })

    expect(apply(switchEntryType(chosenThere, 'EXPENSE', categories)).accountId).toBe('acct-1')
    expect(apply(switchEntryType(notChosenThere, 'EXPENSE', categories)).accountId).toBe('acct-3')
  })
})
