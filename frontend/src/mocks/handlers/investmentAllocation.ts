import { http, HttpResponse } from 'msw'
import type {
  AllocationRow,
  InvestmentAllocationTotals,
} from '../../api/investments/allocation/investmentAllocation'
import { seedInvestmentAccount } from './accounts'

/**
 * Seed rows of `GET /api/investments/allocation?groupBy=CATEGORY`: Fixed Income (stale - a trade
 * is newer than its latest snapshot) and Crypto. Exported so tests can assert against them.
 */
export const seedAllocationByCategory: AllocationRow[] = [
  {
    categoryId: 'icat-crypto',
    categoryName: 'Crypto',
    subcategoryId: null,
    subcategoryName: null,
    accountId: null,
    accountName: null,
    institutionId: null,
    institutionName: null,
    totalValue: 900,
    percentage: 23.1,
    percentageOfCategory: null,
    needsSnapshot: false,
  },
  {
    categoryId: 'icat-fixed',
    categoryName: 'Fixed Income',
    subcategoryId: null,
    subcategoryName: null,
    accountId: null,
    accountName: null,
    institutionId: null,
    institutionName: null,
    totalValue: 3000,
    percentage: 76.9,
    percentageOfCategory: null,
    needsSnapshot: true,
  },
]

/**
 * The same data with `groupBy=SUBCATEGORY`: Fixed Income splits into CDB and Tesouro Selic (whose
 * totals sum to the category's), Crypto has a null sub-category slice (a product without one).
 */
export const seedAllocationBySubcategory: AllocationRow[] = [
  {
    categoryId: 'icat-crypto',
    categoryName: 'Crypto',
    subcategoryId: null,
    subcategoryName: null,
    accountId: null,
    accountName: null,
    institutionId: null,
    institutionName: null,
    totalValue: 900,
    percentage: 23.1,
    percentageOfCategory: 100,
    needsSnapshot: false,
  },
  {
    categoryId: 'icat-fixed',
    categoryName: 'Fixed Income',
    subcategoryId: 'isub-cdb',
    subcategoryName: 'CDB',
    accountId: null,
    accountName: null,
    institutionId: null,
    institutionName: null,
    totalValue: 1000,
    percentage: 25.6,
    percentageOfCategory: 33.3,
    needsSnapshot: true,
  },
  {
    categoryId: 'icat-fixed',
    categoryName: 'Fixed Income',
    subcategoryId: 'isub-selic',
    subcategoryName: 'Tesouro Selic',
    accountId: null,
    accountName: null,
    institutionId: null,
    institutionName: null,
    totalValue: 2000,
    percentage: 51.3,
    percentageOfCategory: 66.7,
    needsSnapshot: false,
  },
]

/**
 * The same portfolio with `groupBy=ACCOUNT` (F023): every holding lives in the one seeded
 * INVESTMENT account, so its total is the same 3900 the category/sub-category rows sum to.
 */
export const seedAllocationByAccount: AllocationRow[] = [
  {
    categoryId: null,
    categoryName: null,
    subcategoryId: null,
    subcategoryName: null,
    accountId: seedInvestmentAccount.id,
    accountName: seedInvestmentAccount.name,
    institutionId: null,
    institutionName: null,
    totalValue: 3900,
    percentage: 100,
    percentageOfCategory: null,
    needsSnapshot: true,
  },
]

/** `groupBy=INSTITUTION` (F030): the same portfolio summed under its one seeded institution. */
export const seedAllocationByInstitution: AllocationRow[] = [
  {
    categoryId: null,
    categoryName: null,
    subcategoryId: null,
    subcategoryName: null,
    accountId: null,
    accountName: null,
    institutionId: 'inst-no-institution',
    institutionName: 'No institution',
    totalValue: 3900,
    percentage: 100,
    percentageOfCategory: null,
    needsSnapshot: true,
  },
]

/** The one portfolio every grouping above splits, as the backend would send its total. */
export const seedAllocationTotals: InvestmentAllocationTotals = { totalValue: 3900 }

const SEEDS: Record<string, AllocationRow[]> = {
  CATEGORY: seedAllocationByCategory,
  SUBCATEGORY: seedAllocationBySubcategory,
  ACCOUNT: seedAllocationByAccount,
  INSTITUTION: seedAllocationByInstitution,
}

export const investmentAllocationHandlers = [
  http.get('/api/investments/allocation', ({ request }) => {
    const groupBy = new URL(request.url).searchParams.get('groupBy') ?? 'CATEGORY'
    return HttpResponse.json({ rows: SEEDS[groupBy], totals: seedAllocationTotals })
  }),
]
