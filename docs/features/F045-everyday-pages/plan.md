# F045 — Action Plan

**Depends on**: F044. See [ADR 0038](../../adr/0038-backend-computes-derived-figures.md).

Branch `feature/f045-everyday-pages`. Backend first: every figure the pages show must exist in the API before the frontend has anything to draw (ADR 0038). Frontend page by page, Dashboard last, since it reuses the Ledger summary, the budget report and the pending list the other pages settle.

## Phase 0 — Decision record
- [x] Write `docs/adr/0038-backend-computes-derived-figures.md` and add its row to `docs/adr/README.md` (done with this spec).
- [x] Update `docs/PRD.md` §6.2, §6.4, §6.5, §6.8, §6.16, §7.2 and `GLOSSARY.md` (Account group) (done with this spec).

## Phase 1 — Backend: figures
- [x] Test first, `NetWorthQuery.changeAsOf` (fixed `Clock`): `comparedTo` is the previous month's last day (also across a year boundary); amount and percent for a rise and a fall; previous value negative gives a percent with the sign of the change; previous value `0` gives `percent` null; `comparedTo` before the series starts gives `null`; percent rounded `HALF_UP` to one decimal.
- [x] Implement `NetWorthChange` and `changeAsOf`; `NetWorthResponse` on `GET /api/net-worth`; controller test for the three cases.
- [x] Test first, `LedgerQuery.summary` equals `find(...).summary()` for the same filter (type, account, category, payment method, search); and `dayTotals`: one per returned date with a transaction, newest first; transfers excluded; a date with only transfers absent; a date cut by the 1,000 cap totals all of its transactions in scope.
- [x] `TransactionRepository.sumAmountByDateAndType` (port, adapter, adapter test); `LedgerDayTotal`; `LedgerQuery.summary` and `dayTotals`; statement-count test (1 and 30 days, same count).
- [x] REST: `GET /api/ledger/summary` (`200`, the ledger's `400`s), `dayTotals` on `GET /api/ledger`; controller tests.
- [x] Test first, `AccountGroup.of` for every `AccountType`; `AccountGroupTotalsQuery`: sums per group, credit card owed as positive, investments at latest snapshot values, closed accounts only with `includeClosed`.
- [x] Implement `AccountGroup`, `AccountGroupTotalsQuery`; `GET /api/accounts/totals` declared before `/{id}`; controller test.
- [x] Test first, `BudgetReportQuery.reportFor`: `remaining` and `overBudget` per line (under, equal, over cap); a line with a null cap gets `remaining` null and `overBudget` false and is left out of `totals`; stopped budgets absent as today; `forMonth` unchanged.
- [x] Implement `reportFor`, `BudgetReport`, `BudgetReportTotals`; `GET /api/budgets/report` returns `{ lines, totals }`; controller test.
- [x] Test first, `MonthlySpendByCategoryQuery.withTotal`: total equals the lines' `BigDecimal` sum, `0.00` for a month with no spend.
- [x] Implement `withTotal`; `GET /api/transactions/spend-by-category` returns `{ lines, total }`; controller test.
- [x] Regenerate `frontend/src/api/generated/schema.ts`.
- [x] `./gradlew spotlessApply` then `scripts/verify.sh backend` (Docker running).

## Phase 2 — Frontend: API layer
- [x] API modules and query hooks for net worth `change`, ledger summary, `dayTotals`, account totals, the budget report and spend-by-category shapes; MSW handlers and fixtures (no previous net worth, previous `0`, a ledger day cut by the cap, a budget over its cap, a budget with no cap yet). Existing consumers compile against the new shapes.

## Phase 3 — Frontend: Ledger and New entry
- [x] Test first, `LedgerTable` / `AccountLedger`: rows grouped under day headers in date order; header shows the day's net from `dayTotals`; a transfers-only day has no total; transfer rows show "from → to"; one card per day, header above it; the phone viewport shows the same rows, no table.
- [x] Implement the day groups (one card per day, header above it), the row layout, the `LedgerFilters` row (search, type chips, filter buttons), the `LedgerSummary` card.
- [ ] Test first, `EntryDialog`: field order starts with Amount; the type control switches forms; a suggestion shows what it fills and fills it; notes hidden behind "+ Add notes" for a new entry and shown when editing an entry with notes; existing save and validation tests pass.
- [ ] Implement the dialog changes, and the single "New entry" header button on `LedgerPage` (opens on Expense; preset category hand-off still works; visible on phones).

## Phase 4 — Frontend: Accounts, Budgets, Recurring
- [ ] Test first, `AccountsPage`: totals strip from `/accounts/totals` and net worth from `/net-worth`; one section per group with its accounts; "Show closed" adds the muted Closed section; the ⋮ menu offers Edit, Close, Delete; the card links to the account page.
- [ ] Implement `AccountsPage` and `AccountCard`.
- [ ] Test first, `BudgetsPage`: overview from `totals`; per-line `actual / cap` and "Over budget" chip only when `overBudget`; no pace or per-day text.
- [ ] Implement the Budgets changes.
- [ ] Extract `ConfirmOccurrenceDialog` and `DismissOccurrenceDialog` from `PendingOccurrencesWidget.tsx`, unless F043 already did; the widget's tests pass unchanged.
- [ ] Test first, `RecurringTemplatesPage` and `MonthStrip`: pending block first with Confirm / Dismiss; strip marks each active template's day (income / bill), outlines today, clamps day 31 in short months, has a text alternative; stopped templates not marked.
- [ ] Implement the Recurring changes.

## Phase 5 — Frontend: Dashboard
- [ ] Test first, `KeyFigureTiles`: net worth with "▲ amount (+x%) vs Month"; amount only when `percent` null; no change line when `change` null; income, expense and net from `/ledger/summary`; waiting count from the pending list and its link to `/recurring`.
- [ ] Implement `KeyFigureTiles`, `BudgetsWidget`, the widget order, `SpendByCategoryWidget` reading `total`.
- [ ] i18n keys in `en` and `pt-BR`.
- [ ] e2e: `dashboard`, `ledger`, `accounts`, `budgets`, `recurring` specs.
- [ ] `scripts/verify.sh frontend e2e`.

## Phase 6 — Docs
- [ ] `CODING_STANDARDS.md`: the ADR 0038 review item.
- [ ] `docs/features/README.md` row verified against what was built, and F045 removed from its "Status" list.
- [ ] `CHANGELOG.md` entry under `[Unreleased]` (`docs/conventions/release.md`).

## Verification
- [ ] On the dev seed, open the Dashboard: the tiles match the Ledger's summary for this month; the net worth change matches net worth now minus net worth at last month's end (check both on `/api/net-worth?asOf=`).
- [ ] On a fresh database with one account created this month: the net worth tile shows no change line.
- [ ] Open the Ledger for a month: day headers show each day's net; a day with only a card payment shows no total; switching the type chip to Income narrows rows and summary together.
- [ ] Add 1,001 entries on one month (seed script) and open it: the list is truncated, the last day's header still shows the whole day's total, and `GET /api/ledger/summary` equals the summary tiles.
- [ ] Press New entry: Amount has focus first; type part of an old description, pick the suggestion: the fields named in its caption fill.
- [ ] Accounts: group totals and net worth match the Dashboard; "Show closed" adds the Closed section; Close from the ⋮ menu asks for confirmation as before.
- [ ] Budgets: push a category over its cap: the "Over budget" chip appears and "Left" goes negative in the overview.
- [ ] Recurring: the pending block confirms and dismisses; the strip marks each template's day and today.
- [ ] Reports → Budgets and spending CSV for the month: same columns and values as before the change.
- [ ] Desktop, tablet and phone widths in dark mode: pages match `mocks/*-desktop.png`, `*-tablet.png`, `*-mobile.png`; the Dashboard in light mode matches F044's `mocks/dashboard-light-*.png`.
- [ ] `scripts/verify.sh backend frontend e2e` (Docker running) all green.
