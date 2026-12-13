import { apiClient } from '../core/client'
import { unwrap } from '../core/apiError'

/** What a Ledger row is: a transaction's own type, or a transfer (F037). */
export type LedgerEntryType = 'INCOME' | 'EXPENSE' | 'TRANSFER'

/** The part of a trade-confirmation line a Ledger row needs (the Buy/Sell chips). */
export interface LedgerTradeLine {
  side: 'BUY' | 'SELL'
  productId: string
}

/**
 * One row of `GET /api/ledger` (F037): flat, `null` where a field does not apply. A transaction has
 * `categoryId`/`accountId`/`paymentMethodId`; a transfer has `fromAccountId`/`toAccountId` and
 * `tradeLines` (empty unless it is a trade confirmation). `id` is the transaction's or the
 * transfer's own id, so `type` picks the endpoint for edit and delete. `amount` is always positive.
 * `recurringTemplateId` is set on a transaction confirmed from a recurring template.
 */
export interface LedgerEntry {
  id: string
  type: LedgerEntryType
  date: string
  amount: number
  description: string
  additionalNotes: string | null
  categoryId: string | null
  accountId: string | null
  paymentMethodId: string | null
  fromAccountId: string | null
  toAccountId: string | null
  tradeLines: LedgerTradeLine[]
  /** A fuel purchase's litres. */
  liters: number | null
  recurringTemplateId: string | null
}

/** A cycle of a recurring template that is not yet due (F043): computed, never stored. */
export interface LedgerUpcomingOccurrence {
  templateId: string
  dueDate: string
  amount: number
  description: string
  categoryId: string
  accountId: string
}

/** A pending occurrence, with its template's description, category and account (F043). */
export interface LedgerPendingOccurrence extends LedgerUpcomingOccurrence {
  occurrenceId: string
}

/** The Recurring section's header amounts, income minus expense (ADR 0038). */
export interface LedgerRecurringTotals {
  /** Over every matching confirmed row, including any the cap left out. */
  confirmed: number
  /** Over the pending and upcoming rows. */
  toGo: number
}

/** The month's Recurring section (F043), each list by date, then description. */
export interface LedgerRecurring {
  confirmed: LedgerEntry[]
  pending: LedgerPendingOccurrence[]
  upcoming: LedgerUpcomingOccurrence[]
  totals: LedgerRecurringTotals
}

/** Income, expense and net of the whole filtered scope; transfers are excluded (PRD S5.5). */
export interface LedgerSummary {
  income: number
  expense: number
  net: number
}

/** One day's figures over every matching transaction of that date, loaded or not. */
export interface LedgerDayTotal extends LedgerSummary {
  date: string
}

export interface Ledger {
  entries: LedgerEntry[]
  summary: LedgerSummary
  /** More rows matched than the two lists hold (the backend caps them at 1,000 together). */
  truncated: boolean
  /** Newest first; a date with only transfers has none. */
  dayTotals: LedgerDayTotal[]
  /** Only when asked for with `recurring`; its confirmed rows are then not in `entries`. */
  recurring: LedgerRecurring | null
}

/**
 * Optional filter dimensions of `GET /api/ledger`; dates are inclusive `YYYY-MM-DD`. An id list
 * matches any of its ids; absent or empty means no filter.
 */
export interface LedgerFilter {
  dateFrom?: string
  dateTo?: string
  type?: LedgerEntryType
  accountId?: string[]
  categoryId?: string[]
  paymentMethodId?: string[]
  /** Text search over description and notes, ignoring case and accents (at most 100 characters). */
  q?: string
  /** Ask for the Recurring section; `dateFrom` and `dateTo` must then be one whole month. */
  recurring?: boolean
}

/** The Ledger for `filter`: transactions and transfers interleaved, newest first. */
export async function getLedger(filter: LedgerFilter = {}): Promise<Ledger> {
  return unwrap(apiClient.get<Ledger>('/ledger', { params: filter }))
}

/** The summary of {@link getLedger} for the same filter, without the rows. */
export async function getLedgerSummary(filter: LedgerFilter = {}): Promise<LedgerSummary> {
  return unwrap(apiClient.get<LedgerSummary>('/ledger/summary', { params: filter }))
}
