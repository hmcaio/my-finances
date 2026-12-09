import type { AuditEntityType } from '../../../api/auditLog/auditLog'
import type { SeedTable } from '../../../i18n/seedNames'

/**
 * How one audited field's value is shown. Chosen by entity type and field name, never by what the
 * value looks like: free text a user typed may read like an enum or a date.
 */
export type FieldFormat =
  | 'money'
  | 'count'
  | 'distance'
  | 'fuelDecimal'
  | 'quantity'
  | 'unitPrice'
  | 'rate'
  | 'share'
  | 'date'
  | 'month'
  | 'categoryType'
  | 'accountType'
  | 'goalStatus'
  | 'fuelType'
  | 'tradeSide'
  /** A reference whose label may be a seeded name. */
  | { seed: SeedTable }
  /** A list of flat records, with their fields in reading order (`jsonb` does not keep one). */
  | { items: Record<string, FieldFormat | 'asStored'> }

/** Fields that mean the same on every entity type that has them. */
const COMMON: Record<string, FieldFormat> = {
  date: 'date',
  closedDate: 'date',
  effectiveFrom: 'month',
  categoryId: { seed: 'categories' },
  paymentMethodId: { seed: 'paymentMethods' },
  institutionId: { seed: 'institutions' },
  investmentCategoryId: { seed: 'investmentCategories' },
  investmentSubcategoryId: { seed: 'investmentSubcategories' },
  segmentId: { seed: 'investmentSegments' },
}

/** A field in neither map (free text, booleans, ids) is shown by the value's own type. */
const BY_ENTITY_TYPE: Partial<Record<AuditEntityType, Record<string, FieldFormat>>> = {
  TRANSACTION: {
    amount: 'money',
    type: 'categoryType',
    fuelType: 'fuelType',
    liters: 'fuelDecimal',
    pricePerLiter: 'fuelDecimal',
    kmSinceLastFill: 'distance',
    odometer: 'distance',
  },
  TRANSFER: {
    amount: 'money',
    taxes: 'money',
    tradeConfirmationLines: {
      items: {
        productId: 'asStored',
        side: 'tradeSide',
        quantity: 'quantity',
        unitPrice: 'unitPrice',
        resultingBalance: 'money',
        closeHolding: 'asStored',
      },
    },
  },
  ACCOUNT: { type: 'accountType', openingBalance: 'money', openingBalanceDate: 'date' },
  CATEGORY: { type: 'categoryType' },
  BUDGET: { monthlyCap: 'money' },
  RECURRING_TEMPLATE: {
    amount: 'money',
    dayOfMonth: 'count',
    count: 'count',
    lastGeneratedFor: 'month',
    firstDate: 'date',
    lastDate: 'date',
  },
  INVESTMENT_SNAPSHOT: { balance: 'money' },
  INVESTMENT_OPENING_POSITION: { asOfDate: 'date', quantity: 'quantity', unitPrice: 'unitPrice' },
  ALLOCATION_PLAN: {
    entries: { items: { investmentProductId: 'asStored', targetPercentage: 'share' } },
  },
  GOAL: {
    targetAmount: 'money',
    targetDate: 'date',
    plannedMonthlyContribution: 'money',
    // Their labels already carry the "%".
    returnPessimistic: 'rate',
    returnBase: 'rate',
    returnOptimistic: 'rate',
    status: 'goalStatus',
    allocations: { items: { productId: 'asStored', percentage: 'share' } },
  },
}

export function fieldFormat(entityType: AuditEntityType, field: string): FieldFormat | undefined {
  return BY_ENTITY_TYPE[entityType]?.[field] ?? COMMON[field]
}
