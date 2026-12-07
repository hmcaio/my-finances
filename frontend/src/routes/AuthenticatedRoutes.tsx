import { Navigate, Route, Routes } from 'react-router-dom'
import {
  AccountDetailPage,
  AccountsPage,
  ActivityPage,
  BudgetsPage,
  DashboardPage,
  FiiPage,
  FuelPage,
  GoalDetailPage,
  GoalsPage,
  InvestmentProductDetailPage,
  InvestmentSnapshotSheetPage,
  InvestmentsPage,
  LedgerPage,
  RecurringTemplatesPage,
  ReportsPage,
  SettingsPage,
} from './lazyPages'
import { SystemValuesRedirect, TransactionsRedirect, TransfersRedirect } from './LegacyRedirects'

/**
 * The route table behind the login. A new route is one `lazyNamed` line in `lazyPages.ts` plus
 * one `<Route>` here. Rendered inside `Layout`, `PageErrorBoundary` and `Suspense` (see `App.tsx`).
 */
export function AuthenticatedRoutes() {
  return (
    <Routes>
      <Route path="/" element={<DashboardPage />} />
      <Route path="/ledger" element={<LedgerPage />} />
      {/* F037: the Transactions and Transfers pages became the Ledger; old links redirect. */}
      <Route path="/transactions" element={<TransactionsRedirect />} />
      <Route path="/fuel" element={<FuelPage />} />
      <Route path="/accounts" element={<AccountsPage />} />
      <Route path="/accounts/:id" element={<AccountDetailPage />} />
      <Route path="/investment-products/:id" element={<InvestmentProductDetailPage />} />
      <Route path="/transfers" element={<TransfersRedirect />} />
      <Route path="/budgets" element={<BudgetsPage />} />
      <Route path="/recurring" element={<RecurringTemplatesPage />} />
      <Route path="/investments" element={<InvestmentsPage />} />
      <Route path="/investments/snapshots" element={<InvestmentSnapshotSheetPage />} />
      <Route path="/goals" element={<GoalsPage />} />
      <Route path="/goals/:id" element={<GoalDetailPage />} />
      <Route path="/fii" element={<FiiPage />} />
      <Route path="/settings" element={<SettingsPage />} />
      <Route path="/settings/:tab" element={<SettingsPage />} />
      <Route
        path="/settings/payment-methods"
        element={<SystemValuesRedirect list="payment-methods" />}
      />
      <Route
        path="/settings/investment-categories"
        element={<SystemValuesRedirect list="investment-categories" />}
      />
      <Route
        path="/settings/investment-segments"
        element={<SystemValuesRedirect list="investment-segments" />}
      />
      <Route path="/reports" element={<ReportsPage />} />
      <Route path="/activity" element={<ActivityPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
