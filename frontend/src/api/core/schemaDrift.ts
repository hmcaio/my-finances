import type { components } from '../generated/schema'
import type { Account, AccountGroupTotals } from '../accounts/accounts'
import type { Budget, BudgetReport, BudgetReportLine, BudgetReportTotals } from '../budgets/budgets'
import type { Category } from '../categories/categories'
import type { Institution } from '../institutions/institutions'
import type {
  InvestmentCategory,
  InvestmentSubcategoryEntry,
} from '../investments/taxonomy/investmentCategories'
import type {
  AllocationRow,
  InvestmentAllocation,
  InvestmentAllocationTotals,
} from '../investments/allocation/investmentAllocation'
import type { InvestmentHolding } from '../investments/products/investmentHoldings'
import type {
  InvestmentProduct,
  InvestmentProductPage,
} from '../investments/products/investmentProducts'
import type { InvestmentSnapshot } from '../investments/products/investmentSnapshots'
import type {
  ProductValueSeries,
  ValueSeriesPoint,
} from '../investments/products/investmentValueSeries'
import type { NetWorth, NetWorthChange, NetWorthPoint } from '../netWorth/netWorth'
import type { PaymentMethod } from '../paymentMethods/paymentMethods'
import type {
  PendingRecurringOccurrence,
  RecurringTemplate,
} from '../recurringTemplates/recurringTemplates'
import type {
  EmergencyFundSuggestion,
  Goal,
  GoalAllocation,
  GoalPoint,
  GoalProjection,
  GoalSummary,
  ProductGoalAllocation,
  ScenarioProjection,
} from '../goals/goals'
import type {
  Ledger,
  LedgerDayTotal,
  LedgerEntry,
  LedgerPendingOccurrence,
  LedgerRecurring,
  LedgerRecurringTotals,
  LedgerSummary,
  LedgerTradeLine,
  LedgerUpcomingOccurrence,
} from '../ledger/ledger'
import type { CategorySpend, MonthlySpend, Transaction } from '../transactions/transactions'
import type { Transfer } from '../transfers/transfers'

/**
 * Compile-time drift check between the hand-written response interfaces in `src/api/*.ts` (which
 * the pages and MSW handlers use, with the non-optional fields springdoc doesn't emit `required`
 * for) and the generated `schema.ts`. Each `Assert<SameKeys<...>>` below fails `npm run build`
 * (tsc) when a field exists on one side only - e.g. a new backend field that nobody added to the
 * interface, or a stale field left on it. Types only; nothing here exists at runtime, and the
 * file is not imported anywhere (tsc still checks it, being under `src`).
 *
 * Only the key sets are compared, not field types: the interfaces deliberately narrow the
 * generated `T | undefined` to `T` (and add `| null`). If a check fails, regenerate the schema
 * (`npm run generate-api-types`) and update the interface.
 *
 * Deliberately not covered: query params (not a response schema) and the request types (already
 * aliases of the generated ones).
 */

type Assert<T extends true> = T
type SameKeys<A, B> = [keyof A] extends [keyof B]
  ? [keyof B] extends [keyof A]
    ? true
    : false
  : false

type Schemas = components['schemas']

export type AccountKeys = Assert<SameKeys<Account, Schemas['AccountResponse']>>
export type BudgetKeys = Assert<SameKeys<Budget, Schemas['BudgetResponse']>>
export type BudgetReportLineKeys = Assert<
  SameKeys<BudgetReportLine, Schemas['BudgetReportLineResponse']>
>
export type CategoryKeys = Assert<SameKeys<Category, Schemas['CategoryResponse']>>
export type InstitutionKeys = Assert<SameKeys<Institution, Schemas['InstitutionResponse']>>
export type InvestmentCategoryKeys = Assert<
  SameKeys<InvestmentCategory, Schemas['InvestmentCategoryResponse']>
>
export type InvestmentSubcategoryEntryKeys = Assert<
  SameKeys<InvestmentSubcategoryEntry, Schemas['InvestmentSubcategoryEntry']>
>
export type InvestmentProductKeys = Assert<
  SameKeys<InvestmentProduct, Schemas['InvestmentProductResponse']>
>
export type InvestmentProductPageKeys = Assert<
  SameKeys<InvestmentProductPage, Schemas['PagedModelInvestmentProductResponse']>
>
export type InvestmentHoldingKeys = Assert<
  SameKeys<InvestmentHolding, Schemas['InvestmentHoldingResponse']>
>
export type InvestmentHoldingLatestSnapshotKeys = Assert<
  SameKeys<NonNullable<InvestmentHolding['latestSnapshot']>, Schemas['LatestSnapshotResponse']>
>
export type InvestmentSnapshotKeys = Assert<
  SameKeys<InvestmentSnapshot, Schemas['InvestmentSnapshotResponse']>
>
export type AllocationRowKeys = Assert<SameKeys<AllocationRow, Schemas['AllocationRowResponse']>>
export type InvestmentAllocationKeys = Assert<
  SameKeys<InvestmentAllocation, Schemas['InvestmentAllocationResponse']>
>
export type InvestmentAllocationTotalsKeys = Assert<
  SameKeys<InvestmentAllocationTotals, Schemas['InvestmentAllocationTotalsResponse']>
>
export type ProductValueSeriesKeys = Assert<
  SameKeys<ProductValueSeries, Schemas['ProductSeriesResponse']>
>
export type ValueSeriesPointKeys = Assert<
  SameKeys<ValueSeriesPoint, Schemas['SeriesPointResponse']>
>
// F034/ADR 0028: InvestmentSubcategory lost its standalone REST endpoints and response schema -
// it's read only nested under InvestmentCategory (InvestmentSubcategoryEntryKeys above covers
// that shape), so there is no longer a standalone InvestmentSubcategoryResponse to drift-check.
export type NetWorthPointKeys = Assert<SameKeys<NetWorthPoint, Schemas['NetWorthPointResponse']>>
export type NetWorthKeys = Assert<SameKeys<NetWorth, Schemas['NetWorthResponse']>>
export type NetWorthChangeKeys = Assert<SameKeys<NetWorthChange, Schemas['NetWorthChangeResponse']>>
export type PaymentMethodKeys = Assert<SameKeys<PaymentMethod, Schemas['PaymentMethodResponse']>>
export type PendingRecurringOccurrenceKeys = Assert<
  SameKeys<PendingRecurringOccurrence, Schemas['PendingRecurringOccurrenceResponse']>
>
export type RecurringTemplateKeys = Assert<
  SameKeys<RecurringTemplate, Schemas['RecurringTemplateResponse']>
>
export type CategorySpendKeys = Assert<SameKeys<CategorySpend, Schemas['CategorySpendResponse']>>
export type TransactionKeys = Assert<SameKeys<Transaction, Schemas['TransactionResponse']>>
export type TransferKeys = Assert<SameKeys<Transfer, Schemas['TransferResponse']>>
// The paged envelope's nested `page` metadata (the investment product list is the remaining pager).
export type PageMetadataKeys = Assert<
  SameKeys<InvestmentProductPage['page'], Schemas['PageMetadata']>
>
// F037: the Ledger response and its parts.
export type LedgerKeys = Assert<SameKeys<Ledger, Schemas['LedgerResponse']>>
export type LedgerEntryKeys = Assert<SameKeys<LedgerEntry, Schemas['LedgerEntryResponse']>>
export type LedgerSummaryKeys = Assert<SameKeys<LedgerSummary, Schemas['LedgerSummaryResponse']>>
export type LedgerTradeLineKeys = Assert<
  SameKeys<LedgerTradeLine, Schemas['LedgerTradeLineResponse']>
>
// F039: goals, their allocations, the projection and the helpers.
export type GoalKeys = Assert<SameKeys<Goal, Schemas['GoalResponse']>>
export type GoalAllocationKeys = Assert<SameKeys<GoalAllocation, Schemas['AllocationResponse']>>
export type GoalSummaryKeys = Assert<SameKeys<GoalSummary, Schemas['GoalSummaryResponse']>>
export type GoalProjectionKeys = Assert<SameKeys<GoalProjection, Schemas['GoalProjectionResponse']>>
export type ScenarioProjectionKeys = Assert<
  SameKeys<ScenarioProjection, Schemas['ScenarioProjectionResponse']>
>
export type GoalPointKeys = Assert<SameKeys<GoalPoint, Schemas['GoalPointResponse']>>
export type EmergencyFundSuggestionKeys = Assert<
  SameKeys<EmergencyFundSuggestion, Schemas['EmergencyFundSuggestionResponse']>
>
export type ProductGoalAllocationKeys = Assert<
  SameKeys<ProductGoalAllocation, Schemas['ProductGoalAllocationResponse']>
>
// F045: the figures the redesigned pages show.
export type LedgerDayTotalKeys = Assert<SameKeys<LedgerDayTotal, Schemas['LedgerDayTotalResponse']>>
// F043: the Ledger's Recurring section.
export type LedgerRecurringKeys = Assert<
  SameKeys<LedgerRecurring, Schemas['LedgerRecurringResponse']>
>
export type LedgerPendingOccurrenceKeys = Assert<
  SameKeys<LedgerPendingOccurrence, Schemas['LedgerPendingOccurrenceResponse']>
>
export type LedgerUpcomingOccurrenceKeys = Assert<
  SameKeys<LedgerUpcomingOccurrence, Schemas['LedgerUpcomingOccurrenceResponse']>
>
export type LedgerRecurringTotalsKeys = Assert<
  SameKeys<LedgerRecurringTotals, Schemas['LedgerRecurringTotalsResponse']>
>
export type AccountGroupTotalsKeys = Assert<
  SameKeys<AccountGroupTotals, Schemas['AccountGroupTotalsResponse']>
>
export type BudgetReportKeys = Assert<SameKeys<BudgetReport, Schemas['BudgetReportResponse']>>
export type BudgetReportTotalsKeys = Assert<
  SameKeys<BudgetReportTotals, Schemas['BudgetReportTotalsResponse']>
>
export type MonthlySpendKeys = Assert<SameKeys<MonthlySpend, Schemas['MonthlySpendResponse']>>
