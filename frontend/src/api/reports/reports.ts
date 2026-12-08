import type { AxiosResponse } from 'axios'
import { apiClient } from '../core/client'
import { unwrap } from '../core/apiError'
import type { NetWorthGranularity } from '../netWorth/netWorth'
import { today } from '../../utils/localDate'
import i18n from '../../i18n/i18n'
import type { QualifiedKey } from '../../i18n/translate'

/** The eleven curated report types (F030 spec, PRD S6.9), replacing F013's all-entity export. */
export type ReportType =
  | 'TRANSACTIONS_TRANSFERS'
  | 'ACCOUNT_BALANCES'
  | 'FII_PORTFOLIO'
  | 'FUEL_HISTORY'
  | 'BUDGETS_SPENDING'
  | 'INVESTMENTS'
  | 'NET_WORTH_TREND'
  | 'RECURRING_TEMPLATES'
  | 'INVESTMENT_ALLOCATION'
  | 'DIVIDEND_INCOME'
  | 'ANNUAL_SUMMARY'

/** Which shared filter dimensions a report type actually reads - drives which controls show. */
export type ReportFilterDimension =
  'dateRange' | 'asOfDate' | 'account' | 'category' | 'vehicle' | 'month' | 'netWorthGranularity'

export interface ReportTypeInfo {
  type: ReportType
  /** `t()` key for the report's name (F033/ADR 0027 - was a literal English `label` string). */
  labelKey: QualifiedKey
  /** `t()` key for the card's one line on what the report holds (F046). */
  descriptionKey: QualifiedKey
  /** The files its backend generator renders; two of them come as a ZIP even on their own. */
  formats: ('CSV' | 'PDF')[]
  /** Matches backend `ReportType.slug()` - used to name a bare (non-zip) downloaded file. */
  slug: string
  dimensions: ReportFilterDimension[]
}

/** One entry per type, in the order the page lists them (PRD S6.9's own numbering). */
export const REPORT_TYPES: ReportTypeInfo[] = [
  {
    type: 'TRANSACTIONS_TRANSFERS',
    labelKey: 'reports:types.transactionsTransfers',
    descriptionKey: 'reports:descriptions.transactionsTransfers',
    formats: ['CSV'],
    slug: 'transactions-transfers',
    dimensions: ['dateRange', 'account', 'category'],
  },
  {
    type: 'ACCOUNT_BALANCES',
    labelKey: 'reports:types.accountBalances',
    descriptionKey: 'reports:descriptions.accountBalances',
    formats: ['CSV'],
    slug: 'account-balances',
    dimensions: ['asOfDate', 'account'],
  },
  {
    type: 'FII_PORTFOLIO',
    labelKey: 'reports:types.fiiPortfolio',
    descriptionKey: 'reports:descriptions.fiiPortfolio',
    formats: ['CSV', 'PDF'],
    slug: 'fii-portfolio',
    dimensions: ['month'],
  },
  {
    type: 'FUEL_HISTORY',
    labelKey: 'reports:types.fuelHistory',
    descriptionKey: 'reports:descriptions.fuelHistory',
    formats: ['CSV'],
    slug: 'fuel-history',
    dimensions: ['dateRange', 'vehicle'],
  },
  {
    type: 'BUDGETS_SPENDING',
    labelKey: 'reports:types.budgetsSpending',
    descriptionKey: 'reports:descriptions.budgetsSpending',
    formats: ['CSV', 'PDF'],
    slug: 'budgets-spending',
    dimensions: ['month'],
  },
  {
    type: 'INVESTMENTS',
    labelKey: 'reports:types.investments',
    descriptionKey: 'reports:descriptions.investments',
    formats: ['CSV'],
    slug: 'investments',
    dimensions: ['asOfDate', 'dateRange'],
  },
  {
    type: 'NET_WORTH_TREND',
    labelKey: 'reports:types.netWorthTrend',
    descriptionKey: 'reports:descriptions.netWorthTrend',
    formats: ['CSV'],
    slug: 'net-worth-trend',
    dimensions: ['dateRange', 'netWorthGranularity'],
  },
  {
    type: 'RECURRING_TEMPLATES',
    labelKey: 'reports:types.recurringTemplates',
    descriptionKey: 'reports:descriptions.recurringTemplates',
    formats: ['CSV'],
    slug: 'recurring-templates',
    dimensions: ['asOfDate'],
  },
  {
    type: 'INVESTMENT_ALLOCATION',
    labelKey: 'reports:types.investmentAllocation',
    descriptionKey: 'reports:descriptions.investmentAllocation',
    formats: ['CSV'],
    slug: 'investment-allocation',
    dimensions: ['asOfDate', 'month'],
  },
  {
    type: 'DIVIDEND_INCOME',
    labelKey: 'reports:types.dividendIncome',
    descriptionKey: 'reports:descriptions.dividendIncome',
    formats: ['CSV'],
    slug: 'dividend-income',
    dimensions: ['dateRange'],
  },
  {
    type: 'ANNUAL_SUMMARY',
    labelKey: 'reports:types.annualSummary',
    descriptionKey: 'reports:descriptions.annualSummary',
    formats: ['CSV'],
    slug: 'annual-summary',
    dimensions: ['month'],
  },
]

/**
 * Every optional filter dimension (F030 spec): each report type reads only the fields it has a
 * use for, same shape as the backend's `ReportFilter`. `month` doubles as the Annual Summary
 * report's year selector.
 */
export interface ReportFilter {
  dateFrom?: string
  dateTo?: string
  asOfDate?: string
  accountId?: string
  categoryId?: string
  vehicleId?: string
  month?: string
  netWorthGranularity?: NetWorthGranularity
}

/** Resolved via the `i18next` singleton, not the `useTranslation()` hook (same `apiError.ts`
 * pattern, `docs/conventions/frontend-i18n.md`) - this module is plain data/HTTP, not a React component. */
export function reversedRangeMessage(): string {
  return i18n.t('reports:reversedRangeMessage')
}

/**
 * Generates and downloads the selected reports (F030 spec's `POST /api/reports`). Goes through
 * the shared Axios client (so `X-Request-Id` is sent) with an `arraybuffer` response (same
 * MSW-on-Node-22 reasoning F013's `export.ts` documented) - `Content-Disposition` isn't exposed to
 * the dev server's cross-origin requests, but `Content-Type` is a CORS-safelisted response header,
 * so the saved file's name/extension are derived from it instead of being duplicated here.
 */
export async function downloadReports(
  types: ReportType[],
  filter: ReportFilter = {},
): Promise<void> {
  const response = await unwrap<AxiosResponse<ArrayBuffer>>(
    apiClient
      .post<ArrayBuffer>('/reports', { types, filter }, { responseType: 'arraybuffer' })
      .then((res) => ({ data: res })),
  )
  const contentType = String(response.headers['content-type'] ?? '')
  const { extension, mimeType } = extensionFor(contentType)
  saveBlob(new Blob([response.data], { type: mimeType }), fileName(types, extension))
}

function fileName(types: ReportType[], extension: string): string {
  return extension === 'zip' || types.length !== 1
    ? `my-finances-reports-${today()}.zip`
    : `my-finances-${slugOf(types[0])}-${today()}.${extension}`
}

/**
 * The name the download of `types` will have, said before generating it (F046). Mirrors the
 * backend's rule (`ReportService`): one file comes as it is, more than one as a ZIP.
 */
export function expectedReportFileName(types: ReportType[]): string {
  const formats = REPORT_TYPES.find((t) => t.type === types[0])?.formats ?? []
  const bare = types.length === 1 && formats.length === 1
  return fileName(types, bare ? formats[0].toLowerCase() : 'zip')
}

function slugOf(type: ReportType): string {
  return REPORT_TYPES.find((t) => t.type === type)?.slug ?? type.toLowerCase()
}

function extensionFor(contentType: string): { extension: string; mimeType: string } {
  if (contentType.includes('zip')) return { extension: 'zip', mimeType: 'application/zip' }
  if (contentType.includes('pdf')) return { extension: 'pdf', mimeType: 'application/pdf' }
  return { extension: 'csv', mimeType: 'text/csv' }
}

function saveBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
