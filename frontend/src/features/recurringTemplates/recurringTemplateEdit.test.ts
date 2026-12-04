import { describe, expect, it } from 'vitest'
import type { TransactionDescriptionSuggestion } from '../../api/transactions/transactions'
import {
  applyRecurringTemplateSuggestion,
  EMPTY_RECURRING_TEMPLATE_CREATE_FORM,
  patchRecurringTemplateForm,
  type RecurringTemplateOffer,
} from './recurringTemplateEdit'

const offer: RecurringTemplateOffer = {
  categoryIds: ['cat-1', 'cat-3'],
  accountIds: ['acct-1', 'acct-3'],
}

function pick(row: Partial<TransactionDescriptionSuggestion>) {
  return {
    description: 'Internet',
    row: {
      description: 'Internet',
      categoryId: 'cat-3',
      accountId: 'acct-3',
      paymentMethodId: 'pm-1',
      vehicleId: null,
      fuelType: null,
      ...row,
    },
  }
}

describe('applyRecurringTemplateSuggestion (F042)', () => {
  it('fills description, category and account, never amount or day of month', () => {
    const form = patchRecurringTemplateForm(EMPTY_RECURRING_TEMPLATE_CREATE_FORM, {
      amount: '99',
      dayOfMonth: '5',
    })

    expect(applyRecurringTemplateSuggestion(form, pick({}), offer)).toEqual({
      ...form,
      description: 'Internet',
      categoryId: 'cat-3',
      accountId: 'acct-3',
    })
  })

  it('keeps what the user chose and replaces what an earlier pick filled', () => {
    const chosen = patchRecurringTemplateForm(EMPTY_RECURRING_TEMPLATE_CREATE_FORM, {
      accountId: 'acct-1',
    })
    const picked = applyRecurringTemplateSuggestion(chosen, pick({}), offer)

    const again = applyRecurringTemplateSuggestion(picked, pick({ categoryId: 'cat-1' }), offer)

    expect(again).toMatchObject({ categoryId: 'cat-1', accountId: 'acct-1' })
  })

  it('skips a category or account the form does not offer', () => {
    const next = applyRecurringTemplateSuggestion(
      EMPTY_RECURRING_TEMPLATE_CREATE_FORM,
      pick({ categoryId: 'cat-fuel', accountId: 'acct-2' }),
      offer,
    )

    expect(next).toMatchObject({ description: 'Internet', categoryId: '', accountId: '' })
  })
})
