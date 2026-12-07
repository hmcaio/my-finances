import { apiClient } from '../core/client'
import { unwrap } from '../core/apiError'
import type { components } from '../generated/schema'

export type AccountType = 'CHECKING' | 'SAVINGS' | 'CASH_WALLET' | 'CREDIT_CARD' | 'INVESTMENT'

/** An Account as returned by the API (PRD S5.4), including its computed running `balance`. */
export interface Account {
  id: string
  name: string
  institutionId: string
  type: AccountType
  /** `null` for an INVESTMENT account, whose value comes from snapshots (F008, ADR 0012). */
  openingBalance: number | null
  openingBalanceDate: string | null
  closedDate: string | null
  closed: boolean
  balance: number
}

/** How many accounts exist, closed ones included: the answer of `GET /accounts/count`. */
export interface AccountCount {
  count: number
}

/** Current balances per account group (GLOSSARY.md); `creditCardsOwed` is positive. */
export interface AccountGroupTotals {
  cashAndBank: number
  creditCardsOwed: number
  investments: number
}

export type CreateAccountRequest = components['schemas']['CreateAccountRequest']
export type UpdateAccountRequest = components['schemas']['UpdateAccountRequest']

/**
 * Fetches accounts. Closed accounts are excluded by default (`includeClosed` mirrors the
 * backend's default-exclude query param, F003 spec) - they drop out of "create new" pickers and
 * the live balances widget but stay browsable via {@link getAccount}.
 */
export async function getAccounts(includeClosed = false): Promise<Account[]> {
  return unwrap(apiClient.get<Account[]>('/accounts', { params: { includeClosed } }))
}

export async function getAccountTotals(includeClosed = false): Promise<AccountGroupTotals> {
  return unwrap(
    apiClient.get<AccountGroupTotals>('/accounts/totals', { params: { includeClosed } }),
  )
}

/**
 * Counts every account, closed and investment ones included, without computing any balance. The
 * onboarding gate asks this instead of {@link getAccounts}, so the app shell does not wait on the
 * balance computation (issue #189).
 */
export async function getAccountCount(): Promise<AccountCount> {
  return unwrap(apiClient.get<AccountCount>('/accounts/count'))
}

/** Fetches one account's detail, including its running balance as of `asOf` (default: today). */
export async function getAccount(id: string, asOf?: string): Promise<Account> {
  return unwrap(apiClient.get<Account>(`/accounts/${id}`, { params: asOf ? { asOf } : undefined }))
}

export async function createAccount(request: CreateAccountRequest): Promise<Account> {
  return unwrap(apiClient.post<Account>('/accounts', request))
}

/** Edits name/institution only (`institutionId` is required, F017). Type and opening balance/date
 * are immutable (F003 spec). */
export async function editAccount(id: string, request: UpdateAccountRequest): Promise<Account> {
  return unwrap(apiClient.patch<Account>(`/accounts/${id}`, request))
}

/** Closes an account. Not reversible through the UI - no "reopen" flow (F003 spec). A `409` is
 * `AccountAlreadyClosedException` or (F008) `InvestmentAccountHasOpenHoldingsException`
 * (F031/ADR 0026, see `PROBLEM_TYPE_MESSAGES` in `apiError.ts`). */
export async function closeAccount(id: string): Promise<Account> {
  return unwrap(apiClient.post<Account>(`/accounts/${id}/close`))
}

/** Hard-deletes an account that has no history (ADR 0017); a `409` means it's referenced by a
 * transaction, transfer, recurring template or investment product (`AccountHasHistoryException`,
 * F031/ADR 0026). */
export async function deleteAccount(id: string): Promise<void> {
  await unwrap(apiClient.delete<void>(`/accounts/${id}`))
}
