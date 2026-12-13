import { http, HttpResponse } from 'msw'
import type {
  Ledger,
  LedgerDayTotal,
  LedgerEntry,
  LedgerEntryType,
  LedgerPendingOccurrence,
  LedgerRecurring,
  LedgerSummary,
} from '../../api/ledger/ledger'
import type { Transaction } from '../../api/transactions/transactions'
import type { Transfer } from '../../api/transfers/transfers'
import { seedCategories } from './categories'
import { mockTemplateIdByVersionId, pendingOccurrences, templates } from './recurringTemplates'
import { seedGroceriesTransaction, transactions } from './transactions'
import { seedBitcoinBuyTransfer, transfers } from './transfers'

/** The backend's cap on a Ledger response (`LedgerQuery.MAX_ENTRIES`). */
export const LEDGER_MAX_ENTRIES = 1000

/** Longest `q` the backend accepts before answering 400 (`MAX_SEARCH_TEXT_LENGTH`). */
const MAX_SEARCH_LENGTH = 100

/** Lower-case and strip accents, like Postgres `lower(unaccent(x))`. */
function fold(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

function matchesSearch(search: string, description: string, notes: string | null): boolean {
  const needle = fold(search)
  return fold(description).includes(needle) || (notes !== null && fold(notes).includes(needle))
}

function fromTransaction(t: Transaction): LedgerEntry {
  return {
    id: t.id,
    type: t.type,
    date: t.date,
    amount: t.amount,
    description: t.description,
    additionalNotes: t.additionalNotes,
    categoryId: t.categoryId,
    accountId: t.accountId,
    paymentMethodId: t.paymentMethodId,
    fromAccountId: null,
    toAccountId: null,
    tradeLines: [],
    liters: t.liters,
    recurringTemplateId: mockTemplateIdByVersionId[t.recurringTemplateVersionId ?? ''] ?? null,
  }
}

function fromTransfer(t: Transfer): LedgerEntry {
  return {
    id: t.id,
    type: 'TRANSFER',
    date: t.date,
    amount: t.amount,
    description: t.description,
    additionalNotes: t.additionalNotes,
    categoryId: null,
    accountId: null,
    paymentMethodId: null,
    fromAccountId: t.fromAccountId,
    toAccountId: t.toAccountId,
    tradeLines: (t.tradeConfirmation?.lines ?? []).map((l) => ({
      side: l.side,
      productId: l.productId,
    })),
    liters: null,
    recurringTemplateId: null,
  }
}

/** Date descending, then transactions before transfers, then id descending (`LedgerQuery`). */
function newestFirst(a: LedgerEntry, b: LedgerEntry): number {
  if (a.date !== b.date) return a.date < b.date ? 1 : -1
  const aTransfer = a.type === 'TRANSFER'
  const bTransfer = b.type === 'TRANSFER'
  if (aTransfer !== bTransfer) return aTransfer ? 1 : -1
  return a.id < b.id ? 1 : a.id > b.id ? -1 : 0
}

const round2 = (n: number) => Math.round(n * 100) / 100

function summaryOf(rows: Transaction[]): LedgerSummary {
  const sum = (type: Transaction['type']) =>
    rows.filter((t) => t.type === type).reduce((total, t) => total + t.amount, 0)
  const income = sum('INCOME')
  const expense = sum('EXPENSE')
  return { income: round2(income), expense: round2(expense), net: round2(income - expense) }
}

/** One total per date among `entries` that has a matching transaction, newest first. */
function dayTotalsOf(entries: LedgerEntry[], matching: Transaction[]): LedgerDayTotal[] {
  return [...new Set(entries.map((entry) => entry.date))].flatMap((date) => {
    const rows = matching.filter((t) => t.date === date)
    return rows.length === 0 ? [] : [{ date, ...summaryOf(rows) }]
  })
}

/**
 * The filter both Ledger endpoints share, over the same in-memory stores as the transactions and
 * transfers handlers, so a create, edit or delete through those shows up after the refetch.
 * Mirrors `LedgerQuery`: `type` picks the side(s) read, a category or payment method excludes
 * transfers, the id params repeat and match any value, `accountId` matches a transaction's account
 * or either side of a transfer, and `q` ignores case and accents over description and notes.
 */
function matchingRows(url: URL) {
  const dateFrom = url.searchParams.get('dateFrom')
  const dateTo = url.searchParams.get('dateTo')
  const type = url.searchParams.get('type') as LedgerEntryType | null
  const accountIds = url.searchParams.getAll('accountId')
  const categoryIds = url.searchParams.getAll('categoryId')
  const paymentMethodIds = url.searchParams.getAll('paymentMethodId')
  const matches = (ids: string[], id: string) => ids.length === 0 || ids.includes(id)
  const search = url.searchParams.get('q')?.trim() ?? ''
  const inScope = (date: string) => (!dateFrom || date >= dateFrom) && (!dateTo || date <= dateTo)

  const readsTransactions = type !== 'TRANSFER'
  const readsTransfers =
    type !== 'INCOME' &&
    type !== 'EXPENSE' &&
    categoryIds.length === 0 &&
    paymentMethodIds.length === 0

  const matchingTransactions = readsTransactions
    ? transactions
        .list()
        .filter((t) => inScope(t.date))
        .filter((t) => !type || t.type === type)
        .filter((t) => matches(accountIds, t.accountId))
        .filter((t) => matches(categoryIds, t.categoryId))
        .filter((t) => matches(paymentMethodIds, t.paymentMethodId))
        .filter((t) => !search || matchesSearch(search, t.description, t.additionalNotes))
    : []
  const matchingTransfers = readsTransfers
    ? transfers
        .list()
        .filter((t) => inScope(t.date))
        .filter((t) => matches(accountIds, t.fromAccountId) || matches(accountIds, t.toAccountId))
        .filter((t) => !search || matchesSearch(search, t.description, t.additionalNotes))
    : []
  return { matchingTransactions, matchingTransfers, search }
}

/** By date, then description: the Recurring section's order. */
function calendarOrder(
  a: { date: string; description: string },
  b: { date: string; description: string },
) {
  return a.date.localeCompare(b.date) || a.description.localeCompare(b.description)
}

/** `dateFrom` and `dateTo` are the first and last day of one month. */
function isWholeMonth(dateFrom: string | null, dateTo: string | null): boolean {
  if (!dateFrom?.endsWith('-01') || !dateTo) return false
  const [year, month] = dateFrom.split('-').map(Number)
  return dateTo === `${dateFrom.slice(0, 8)}${new Date(year, month, 0).getDate()}`
}

/**
 * The month's pending occurrences, filtered through their templates like
 * `LedgerRecurringSectionQuery`. The mock keeps no generation cursor, so it has no upcoming row:
 * {@link ledgerRecurringMonthHandler} has all three kinds.
 */
function pendingRows(url: URL): LedgerPendingOccurrence[] {
  const params = url.searchParams
  const type = params.get('type')
  if (type === 'TRANSFER' || params.has('paymentMethodId')) return []
  const matches = (name: string, id: string) => {
    const ids = params.getAll(name)
    return ids.length === 0 || ids.includes(id)
  }
  const search = params.get('q')?.trim() ?? ''
  return pendingOccurrences.list().flatMap((occurrence) => {
    const template = templates.find(occurrence.templateId)
    if (!template) return []
    const category = seedCategories.find((c) => c.id === template.categoryId)
    const description = template.description ?? ''
    const shown =
      occurrence.dueDate >= params.get('dateFrom')! &&
      occurrence.dueDate <= params.get('dateTo')! &&
      matches('accountId', template.accountId) &&
      matches('categoryId', template.categoryId) &&
      (!type || category?.type === type) &&
      (!search || matchesSearch(search, description, null))
    return shown
      ? [
          {
            occurrenceId: occurrence.id,
            templateId: template.id,
            dueDate: occurrence.dueDate,
            amount: occurrence.amount,
            description,
            categoryId: template.categoryId,
            accountId: template.accountId,
          },
        ]
      : []
  })
}

const signedSum = (rows: { amount: number; categoryId: string }[]) =>
  round2(
    rows.reduce((total, row) => {
      const income = seedCategories.find((c) => c.id === row.categoryId)?.type === 'INCOME'
      return total + (income ? row.amount : -row.amount)
    }, 0),
  )

const searchTooLong = () =>
  HttpResponse.json({ type: 'urn:my-finances:error:handler-method-validation' }, { status: 400 })

/**
 * Default `GET /api/ledger` and `/api/ledger/summary` handlers (F037, F045): the list is capped,
 * while the summary and the day totals cover every match (transfers excluded).
 */
export const ledgerHandlers = [
  http.get('/api/ledger', ({ request }) => {
    const url = new URL(request.url)
    const { matchingTransactions, matchingTransfers, search } = matchingRows(url)
    if (search.length > MAX_SEARCH_LENGTH) return searchTooLong()
    const recurring = url.searchParams.get('recurring') === 'true'
    if (
      recurring &&
      !isWholeMonth(url.searchParams.get('dateFrom'), url.searchParams.get('dateTo'))
    ) {
      return HttpResponse.json(
        { type: 'urn:my-finances:error:ledger-recurring-scope' },
        { status: 400 },
      )
    }

    const merged = [
      ...matchingTransactions.map(fromTransaction),
      ...matchingTransfers.map(fromTransfer),
    ].sort(newestFirst)
    const entries = merged.slice(0, LEDGER_MAX_ENTRIES)

    const confirmed = recurring
      ? entries.filter((entry) => entry.recurringTemplateId !== null).sort(calendarOrder)
      : []
    const pending = recurring ? pendingRows(url) : []
    const body: Ledger = {
      entries: recurring ? entries.filter((entry) => entry.recurringTemplateId === null) : entries,
      summary: summaryOf(matchingTransactions),
      truncated: merged.length > LEDGER_MAX_ENTRIES,
      dayTotals: dayTotalsOf(entries, matchingTransactions),
      recurring: recurring
        ? {
            confirmed,
            pending,
            upcoming: [],
            totals: {
              confirmed: summaryOf(
                matchingTransactions.filter((t) => t.recurringTemplateVersionId !== null),
              ).net,
              toGo: signedSum(pending),
            },
          }
        : null,
    }
    return HttpResponse.json(body)
  }),

  http.get('/api/ledger/summary', ({ request }) => {
    const { matchingTransactions, search } = matchingRows(new URL(request.url))
    if (search.length > MAX_SEARCH_LENGTH) return searchTooLong()
    return HttpResponse.json(summaryOf(matchingTransactions))
  }),
]

/**
 * A truncated list whose last day the cap cut: one row of 10.00 is loaded, while the day's total
 * (80.00) covers every transaction of that date.
 */
export const ledgerDayCutByCapHandler = http.get('/api/ledger', () => {
  const body: Ledger = {
    entries: [
      fromTransaction({
        ...seedGroceriesTransaction,
        id: 'txn-cut',
        date: '2026-01-05',
        amount: 10,
        description: 'Last row loaded',
      }),
    ],
    summary: { income: 0, expense: 80, net: -80 },
    truncated: true,
    dayTotals: [{ date: '2026-01-05', income: 0, expense: 80, net: -80 }],
    recurring: null,
  }
  return HttpResponse.json(body)
})

/** Two rows short enough to fit one line each at a desktop width, dated in `month`. */
function shortRows(month: string): LedgerEntry[] {
  return ['Groceries', 'Bakery'].map((description, i) =>
    fromTransaction({
      ...seedGroceriesTransaction,
      id: `txn-short-${i}`,
      date: `${month}-0${5 - i}`,
      description,
    }),
  )
}

/**
 * Two months for the row-height check (issue #324): February 2026 holds two ordinary rows, March
 * the same two plus a trade confirmation, whose chip widens the Account column. Every other month
 * falls through to the default handler.
 */
export const ledgerTradeChipMonthsHandler = http.get('/api/ledger', ({ request }) => {
  const dateFrom = new URL(request.url).searchParams.get('dateFrom')
  const trade = fromTransfer({ ...seedBitcoinBuyTransfer, date: '2026-03-10' })
  const entries =
    dateFrom === '2026-02-01'
      ? shortRows('2026-02')
      : dateFrom === '2026-03-01'
        ? [trade, ...shortRows('2026-03')]
        : undefined
  if (!entries) return
  const body: Ledger = {
    entries,
    summary: { income: 0, expense: 85, net: -85 },
    truncated: false,
    dayTotals: [],
    recurring: null,
  }
  return HttpResponse.json(body)
})

/**
 * A month with all three kinds of recurring row (F043): February 2026 holds Rent confirmed,
 * Internet pending, and Gym and a salary upcoming. The header amounts differ from the rows' sum on
 * purpose, so a test can tell they come from the response (ADR 0038).
 */
export const seedLedgerRecurring: LedgerRecurring = {
  confirmed: [
    {
      ...fromTransaction({
        ...seedGroceriesTransaction,
        id: 'txn-rent',
        date: '2026-02-05',
        amount: 1500,
        description: 'Rent',
      }),
      recurringTemplateId: 'rt-1',
    },
  ],
  pending: [
    {
      occurrenceId: 'pending-internet',
      templateId: 'rt-internet',
      dueDate: '2026-02-03',
      amount: 100,
      description: 'Internet',
      categoryId: 'cat-1',
      accountId: 'acct-1',
    },
  ],
  upcoming: [
    {
      templateId: 'rt-gym',
      dueDate: '2026-02-20',
      amount: 80,
      description: 'Gym',
      categoryId: 'cat-1',
      accountId: 'acct-1',
    },
    {
      templateId: 'rt-salary',
      dueDate: '2026-02-25',
      amount: 3000,
      description: 'Salary',
      categoryId: 'cat-2',
      accountId: 'acct-1',
    },
  ],
  totals: { confirmed: -1525, toGo: 2845 },
}

/** February 2026 as {@link seedLedgerRecurring}; every other request falls through. */
export const ledgerRecurringMonthHandler = http.get('/api/ledger', ({ request }) => {
  const params = new URL(request.url).searchParams
  if (params.get('dateFrom') !== '2026-02-01' || params.get('recurring') !== 'true') return
  const body: Ledger = {
    entries: [],
    summary: { income: 0, expense: 1500, net: -1500 },
    truncated: false,
    dayTotals: [],
    recurring: seedLedgerRecurring,
  }
  return HttpResponse.json(body)
})
