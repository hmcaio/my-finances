import type { SnapshotSheetRow } from '../../../../api/investments/products/investmentSnapshotSheet'
import type { Locale } from '../../../../providers/locale/useLocale'
import { compareNames } from '../../../../utils/sortByName'

export interface SheetGroup {
  accountId: string
  accountName: string
  /** Those that need a snapshot first, then by product name. */
  rows: SnapshotSheetRow[]
  needing: number
}

/** The sheet's rows as one group per account (F049), the accounts in the order the rows come in. */
export function groupByAccount(rows: readonly SnapshotSheetRow[], locale: Locale): SheetGroup[] {
  const compare = compareNames(locale)
  const byAccount = new Map<string, SnapshotSheetRow[]>()
  for (const row of rows) {
    byAccount.set(row.accountId, [...(byAccount.get(row.accountId) ?? []), row])
  }
  return [...byAccount].map(([accountId, accountRows]) => ({
    accountId,
    accountName: accountRows[0].accountName,
    rows: accountRows.toSorted(
      (a, b) =>
        Number(b.needsSnapshot) - Number(a.needsSnapshot) || compare(a.productName, b.productName),
    ),
    needing: accountRows.filter((row) => row.needsSnapshot).length,
  }))
}
