import { apiClient } from '../core/client'
import { unwrap } from '../core/apiError'
import type { components } from '../generated/schema'

/**
 * A Budget as returned by the API (PRD S5.6, F006 spec): one per expense category, with its cap as
 * of the current real-world month. `currentCap`/`currentCapEffectiveFrom` are `null` on the rare
 * case where a Budget exists but no version is effective yet (its only version's `effectiveFrom`
 * is still in the future).
 */
export interface Budget {
  id: string
  categoryId: string
  currentCap: number | null
  currentCapEffectiveFrom: string | null
  /** `true` when budgeting was stopped from a month up to the current one (issue #61): `currentCap`
   * is then `null` and `currentCapEffectiveFrom` is the month it was stopped from. */
  stopped: boolean
}

/** One row of the budget-vs-actual report (F006 spec's `GET /api/budgets/report`). `cap` is
 * `null` when no version is effective yet for the queried month, and `remaining` with it. */
export interface BudgetReportLine {
  categoryId: string
  cap: number | null
  actual: number
  /** `cap - actual`: negative when over. */
  remaining: number | null
  overBudget: boolean
}

/** Totals over the lines that have a cap. */
export interface BudgetReportTotals {
  cap: number
  actual: number
  remaining: number
}

export interface BudgetReport {
  lines: BudgetReportLine[]
  totals: BudgetReportTotals
}

export type CreateBudgetRequest = components['schemas']['CreateBudgetRequest']
export type UpdateBudgetCapRequest = components['schemas']['UpdateBudgetCapRequest']
export type StopBudgetRequest = components['schemas']['StopBudgetRequest']

/** Fetches every Budget, each with its cap as of the current month (F006 spec). */
export async function getBudgets(): Promise<Budget[]> {
  return unwrap(apiClient.get<Budget[]>('/budgets'))
}

/**
 * Creates a Budget for a category plus its first cap. A `409` covers two distinct cases - a
 * non-expense category (`CategoryNotExpenseException`) or a category that's already budgeted
 * (`BudgetAlreadyExistsException`), each with its own message in `apiError.ts`'s
 * `PROBLEM_TYPE_MESSAGES` (F031/ADR 0026) - the create form (F006 spec: "pick an unbudgeted
 * expense category") only offers unbudgeted expense categories in the first place, so this is a
 * fallback for if the picker's own data is stale.
 */
export async function createBudget(request: CreateBudgetRequest): Promise<Budget> {
  return unwrap(apiClient.post<Budget>('/budgets', request))
}

/**
 * Sets a Budget's cap, effective from the given month (F006 spec's `PATCH .../cap`). No `409` case
 * here - unlike create, the only expected error is an unknown budget id (404).
 */
export async function setBudgetCap(id: string, request: UpdateBudgetCapRequest): Promise<Budget> {
  return unwrap(apiClient.patch<Budget>(`/budgets/${id}/cap`, request))
}

/**
 * Stops budgeting from the given month onward (issue #61's `POST .../stop`); earlier months keep
 * their cap and the budget is resumed with `setBudgetCap`. No `409` case - the only expected error
 * is an unknown budget id (404).
 */
export async function stopBudget(id: string, request: StopBudgetRequest): Promise<Budget> {
  return unwrap(apiClient.post<Budget>(`/budgets/${id}/stop`, request))
}

/** Budget-vs-actual for every budgeted category, for a given month (`YYYY-MM`, F006 spec). */
export async function getBudgetReport(month: string): Promise<BudgetReport> {
  return unwrap(apiClient.get<BudgetReport>('/budgets/report', { params: { month } }))
}
