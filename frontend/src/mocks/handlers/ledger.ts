import { http, HttpResponse } from 'msw'
import type { Ledger, LedgerEntry, LedgerEntryType } from '../../api/ledger/ledger'
import type { Transaction } from '../../api/transactions/transactions'
import type { Transfer } from '../../api/transfers/transfers'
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

/**
 * Default `GET /api/ledger` handler (F037), backed by the same in-memory stores as the transactions
 * and transfers handlers, so a create, edit or delete through those shows up here after the
 * refetch. Mirrors `LedgerQuery`: `type` picks the side(s) read, a category or payment method
 * excludes transfers, the id params repeat and match any value, `accountId` matches a
 * transaction's account or either side of a transfer,
 * `q` ignores case and accents over description and notes, the list is capped, and the summary
 * covers every match (transfers excluded) even when the list is truncated.
 */
export const ledgerHandlers = [
  http.get('/api/ledger', ({ request }) => {
    const url = new URL(request.url)
    const dateFrom = url.searchParams.get('dateFrom')
    const dateTo = url.searchParams.get('dateTo')
    const type = url.searchParams.get('type') as LedgerEntryType | null
    const accountIds = url.searchParams.getAll('accountId')
    const categoryIds = url.searchParams.getAll('categoryId')
    const paymentMethodIds = url.searchParams.getAll('paymentMethodId')
    const matches = (ids: string[], id: string) => ids.length === 0 || ids.includes(id)
    const search = url.searchParams.get('q')?.trim() ?? ''

    if (search.length > MAX_SEARCH_LENGTH) {
      return HttpResponse.json(
        { type: 'urn:my-finances:error:handler-method-validation' },
        { status: 400 },
      )
    }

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

    const merged = [
      ...matchingTransactions.map(fromTransaction),
      ...matchingTransfers.map(fromTransfer),
    ].sort(newestFirst)

    const income = matchingTransactions
      .filter((t) => t.type === 'INCOME')
      .reduce((sum, t) => sum + t.amount, 0)
    const expense = matchingTransactions
      .filter((t) => t.type === 'EXPENSE')
      .reduce((sum, t) => sum + t.amount, 0)

    const body: Ledger = {
      entries: merged.slice(0, LEDGER_MAX_ENTRIES),
      summary: { income: round2(income), expense: round2(expense), net: round2(income - expense) },
      truncated: merged.length > LEDGER_MAX_ENTRIES,
    }
    return HttpResponse.json(body)
  }),
]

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
  }
  return HttpResponse.json(body)
})
