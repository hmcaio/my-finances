import { http, HttpResponse } from 'msw'
import type {
  FuelType,
  MonthlySpend,
  Transaction,
  TransactionType,
} from '../../api/transactions/transactions'
import { seedCategories, seedDividendCategory } from './categories'
import { createStore } from '../store'
import { latestPerDescription } from '../descriptionSuggestions'

/**
 * Seed data for the transactions store (read by the single-transaction handler below and by the
 * Ledger's, `ledger.ts`). Spans both seed
 * accounts (`acct-1` open, `acct-2` closed - see `accounts.ts`) and both seed categories (`cat-1`
 * expense, `cat-2` income - see `categories.ts`) so filter tests have something to discriminate
 * on. Exported so tests can assert against it directly (F015 spec's F002 backfill pattern).
 */
/** A transaction with no fuel details (every field F024 added, all `null`) - the shape every
 * non-fuel seed/created row shares. */
export const NO_FUEL_DETAILS = {
  vehicleId: null,
  fuelType: null,
  liters: null,
  pricePerLiter: null,
  kmSinceLastFill: null,
  odometer: null,
  kmPerLiter: null,
  amountPerKm: null,
  litersPerKm: null,
} as const

export const seedTransactions: Transaction[] = [
  {
    id: 'txn-1',
    date: '2026-01-05',
    amount: 42.5,
    categoryId: 'cat-1',
    type: 'EXPENSE',
    accountId: 'acct-1',
    paymentMethodId: 'pm-1',
    recurringTemplateVersionId: null,
    description: 'Weekly groceries',
    additionalNotes: null,
    investmentHoldingId: null,
    ...NO_FUEL_DETAILS,
  },
  {
    id: 'txn-2',
    date: '2026-01-20',
    amount: 3000,
    categoryId: 'cat-2',
    type: 'INCOME',
    accountId: 'acct-1',
    paymentMethodId: 'pm-2',
    recurringTemplateVersionId: null,
    description: 'Monthly salary deposit',
    additionalNotes: 'Direct deposit from employer',
    investmentHoldingId: null,
    ...NO_FUEL_DETAILS,
  },
]

/**
 * Named lookup for the seeded groceries transaction (`txn-1`), so call sites identify it by name
 * instead of indexing into `seedTransactions` by position (frontend test audit's F6 finding).
 */
export const seedGroceriesTransaction = seedTransactions.find(
  (t) => t.description === 'Weekly groceries',
)!

/** Seed data returned by the default `GET /api/transactions/spend-by-category` handler. */
export const seedMonthlySpend: MonthlySpend = {
  lines: [{ categoryId: 'cat-1', total: 42.5 }],
  total: 42.5,
}

const TRANSACTIONS_URL = '/api/transactions'

interface TransactionRequestBody {
  date: string
  amount: number
  categoryId: string
  accountId: string
  paymentMethodId: string
  description: string
  additionalNotes?: string
  vehicleId?: string
  fuelType?: FuelType
  liters?: number
  pricePerLiter?: number
  kmSinceLastFill?: number
  odometer?: number
  investmentHoldingId?: string
}

function typeForCategory(categoryId: string): TransactionType {
  return seedCategories.find((category) => category.id === categoryId)?.type ?? 'EXPENSE'
}

/** The backend's rule (F026): a holding if and only if the category is the dividend category. */
function holdingMismatch(body: TransactionRequestBody) {
  if ((body.categoryId === seedDividendCategory.id) === Boolean(body.investmentHoldingId)) return
  return HttpResponse.json(
    { type: 'urn:my-finances:error:investment-holding-category-mismatch' },
    { status: 400 },
  )
}

/**
 * The fuel fields + computed ratios for a request body (F024): mirrors `FuelRatiosQuery` - every
 * ratio `null` unless `kmSinceLastFill` is given, everything `null` when there's no `vehicleId`.
 */
function fuelFieldsFrom(body: TransactionRequestBody) {
  if (!body.vehicleId) return NO_FUEL_DETAILS
  const km = body.kmSinceLastFill
  const liters = body.liters ?? 0
  return {
    vehicleId: body.vehicleId,
    fuelType: body.fuelType ?? null,
    liters: body.liters ?? null,
    pricePerLiter: body.pricePerLiter ?? null,
    kmSinceLastFill: km ?? null,
    odometer: body.odometer ?? null,
    kmPerLiter: km ? km / liters : null,
    amountPerKm: km ? body.amount / km : null,
    litersPerKm: km ? liters / km : null,
  }
}

/** Exported so `ledger.ts`'s handler reads the same live rows (seed + whatever a test creates). */
export const transactions = createStore(seedTransactions)

/**
 * Default success-path handlers for every transactions endpoint (F004's REST API), backed by an
 * in-memory store restored after each test (see `categories.ts`). List applies the same filter
 * dimensions the real backend does and paginates with the same page/size defaults (page 0,
 * size 20), so `TransactionsPage`'s filter/pagination UI has real behavior to test against without
 * a database. Type is derived from the category, like the real backend does.
 */
export const transactionsHandlers = [
  // Registered before the `/:id` route so these paths aren't taken for an id.
  http.get(`${TRANSACTIONS_URL}/spend-by-category`, () => HttpResponse.json(seedMonthlySpend)),

  // F042: the latest transaction per description and category, holding-linked ones left out.
  http.get(`${TRANSACTIONS_URL}/description-suggestions`, () =>
    HttpResponse.json(
      latestPerDescription(
        transactions.list().filter((t) => t.investmentHoldingId === null),
        (t, folded) => `${folded}|${t.categoryId}`,
      ).map((t) => ({
        description: t.description,
        categoryId: t.categoryId,
        accountId: t.accountId,
        paymentMethodId: t.paymentMethodId,
        vehicleId: t.vehicleId,
        fuelType: t.fuelType,
      })),
    ),
  ),

  http.get(`${TRANSACTIONS_URL}/:id`, ({ params }) => {
    const transaction = transactions.find(params.id as string)
    if (!transaction) return new HttpResponse(null, { status: 404 })
    return HttpResponse.json(transaction)
  }),

  http.post(TRANSACTIONS_URL, async ({ request }) => {
    const body = (await request.json()) as TransactionRequestBody
    const mismatch = holdingMismatch(body)
    if (mismatch) return mismatch
    const created = transactions.add({
      id: transactions.nextId('txn'),
      date: body.date,
      amount: body.amount,
      categoryId: body.categoryId,
      type: typeForCategory(body.categoryId),
      accountId: body.accountId,
      paymentMethodId: body.paymentMethodId,
      recurringTemplateVersionId: null,
      description: body.description,
      additionalNotes: body.additionalNotes ?? null,
      investmentHoldingId: body.investmentHoldingId ?? null,
      ...fuelFieldsFrom(body),
    })
    return HttpResponse.json(created, { status: 201 })
  }),

  http.patch(`${TRANSACTIONS_URL}/:id`, async ({ request, params }) => {
    const body = (await request.json()) as TransactionRequestBody
    const mismatch = holdingMismatch(body)
    if (mismatch) return mismatch
    const updated = transactions.replace(params.id as string, () => ({
      id: params.id as string,
      date: body.date,
      amount: body.amount,
      categoryId: body.categoryId,
      type: typeForCategory(body.categoryId),
      accountId: body.accountId,
      paymentMethodId: body.paymentMethodId,
      recurringTemplateVersionId: null,
      description: body.description,
      additionalNotes: body.additionalNotes ?? null,
      investmentHoldingId: body.investmentHoldingId ?? null,
      ...fuelFieldsFrom(body),
    }))
    return updated ? HttpResponse.json(updated) : new HttpResponse(null, { status: 404 })
  }),

  http.delete(`${TRANSACTIONS_URL}/:id`, ({ params }) => {
    transactions.remove(params.id as string)
    return new HttpResponse(null, { status: 204 })
  }),

  // F024: GET /api/vehicles/:id/fuel-history - registered here (not `vehicles.ts`) since it
  // returns Transaction-shaped rows filtered from this file's own store.
  http.get('/api/vehicles/:id/fuel-history', ({ request, params }) => {
    const url = new URL(request.url)
    const from = url.searchParams.get('from')
    const to = url.searchParams.get('to')
    const rows = transactions
      .list()
      .filter((t) => t.vehicleId === params.id)
      .filter((t) => !from || t.date >= from)
      .filter((t) => !to || t.date <= to)
      .sort((a, b) => (a.date < b.date ? -1 : 1))
    return HttpResponse.json(rows)
  }),
]

/**
 * `409` variant for the closed-account-rejection case (F004 spec's "reject inserting a
 * transaction against a closed Account") - applied via `server.use(...)` in tests that exercise
 * that path, same pattern as `accountAlreadyClosedConflictHandler`.
 */
export const transactionClosedAccountConflictHandler = http.post(TRANSACTIONS_URL, () =>
  HttpResponse.json({ type: 'urn:my-finances:error:account-closed' }, { status: 409 }),
)
