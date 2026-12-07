# F045 — Everyday Pages Redesign

## Summary
The second slice of the UI redesign (F044-F046): the pages used every week, namely Dashboard, Ledger with the New entry dialog, Accounts, Budgets and Recurring, rebuilt on F044's theme and shell. The Dashboard opens with key-figure tiles (net worth and its change since last month; the month's income, expense and net; occurrences waiting to confirm). The Ledger groups rows by day under a header with the day's net. Accounts become cards in account groups with group totals. Budgets get a month overview and an "Over budget" label. Recurring puts pending occurrences first, then a month strip and the templates.

Every new figure comes from the backend ([ADR 0038](../../adr/0038-backend-computes-derived-figures.md)): a net worth change on `GET /api/net-worth`, a ledger summary endpoint, day totals on the ledger, account group totals, budget and spend-by-category totals. Implements PRD §6.2, §6.4, §6.5, §6.8, §6.16 (updated with this spec). Design source: the mocks in [`mocks/`](mocks/).

Product surface: two new endpoints, four response changes (two breaking, for this frontend only), five redesigned pages. No migration.

## Scope
- Backend: `change` on `GET /api/net-worth`; `GET /api/ledger/summary`; `dayTotals` on `GET /api/ledger`; `GET /api/accounts/totals`; the budget report as `{ lines, totals }` with `remaining` and `overBudget` per line; the spend-by-category response as `{ lines, total }`. No migration.
- Frontend: `DashboardPage` and its widgets, `LedgerPage` with `LedgerTable` grouped by day (also on the account page), `EntryDialog` field order and look, `AccountsPage` as grouped cards, `BudgetsPage`, `RecurringTemplatesPage`; API types, MSW handlers and fixtures, i18n (en, pt-BR), unit and e2e tests.
- Docs: ADR 0038 (written with this spec), PRD sections above and §7.2, `GLOSSARY.md` (Account group), `CODING_STANDARDS.md` review item, `docs/features/README.md`.
- Out of scope: see [Non-goals](#non-goals).

## Decisions
See ADR 0038 for why every figure comes from the backend. Implementation-level decisions not already in the ADR:

| Decision | Why |
|---|---|
| Net worth change: `GET /api/net-worth?asOf` returns `change: { comparedTo, amount, percent } \| null`. `comparedTo` is the last day of the month before `asOf`'s month; `amount` is net worth at `asOf` minus net worth at `comparedTo`; `percent` is `amount / abs(previous) * 100`, `HALF_UP` to one decimal. `change` is `null` when `comparedTo` is before the first date the net worth series has (no account existed yet); `percent` is `null` when the previous net worth is `0`. The tile reads "▲ 2,430.10 (+8.9%) vs November", or the amount alone when `percent` is null, or nothing when `change` is null. | Month-end is the natural "last month" and matches the monthly trend's points. Dividing by the absolute value keeps the sign of the percentage equal to the sign of the change when the previous net worth was negative. A `null` instead of `0` keeps "no comparison" from reading as "no change" (ADR 0038). |
| The trend endpoint (`/api/net-worth/trend`) keeps `NetWorthPointResponse`; only the single-point endpoint gets a new `NetWorthResponse` (the point's fields plus `change`). | A change on every trend point would be computed and never shown. |
| `GET /api/ledger/summary` takes the same parameters as `GET /api/ledger` (dates, `type`, `accountId`, `categoryId`, `paymentMethodId`, `q`) and returns `LedgerSummaryResponse` (`income`, `expense`, `net`) from the same `sumAmountByType` aggregate, without loading rows. The Dashboard's income, expense and net tiles call it for the current month. | The Dashboard needs three numbers, not up to 1,000 rows. One filter binding for both endpoints means the tiles and the Ledger's own summary can never disagree. |
| `dayTotals` on `GET /api/ledger`: `[{ date, income, expense, net }]`, newest first, one per date that appears among the returned entries and has at least one transaction. Each covers every transaction of that date in the filtered scope, also when the 1,000-row cap cut the list inside that date. Transfers never count, as in `summary`. A date with only transfers has no entry and its header shows no total. | Bounded by the days on screen, so all-time mode does not return thousands of days. A total over the whole day, not over loaded rows, follows ADR 0038's scope rule. |
| With F043's `recurring=true`, `dayTotals` is computed before the recurring split, like `summary`: a day's total includes the confirmed recurring transactions F043 shows in the Recurring section. | The day header answers "what moved that day", like the month summary answers it for the month; splitting it would make the day totals no longer add up to the summary. |
| `GET /api/accounts/totals?includeClosed=false` → `{ cashAndBank, creditCardsOwed, investments }`: the sums of current balances per account group (glossary: Account group), credit cards as a positive amount owed, investment accounts at their holdings' latest snapshot values. The Accounts page's net worth tile reads `GET /api/net-worth`, not a sum of the three. | Net worth already has one definition and one endpoint (F010); the Accounts page must show the same figure as the Dashboard. |
| Budget report: `GET /api/budgets/report?month` returns `{ lines: [{ categoryId, cap, actual, remaining, overBudget }], totals: { cap, actual, remaining } }`. `remaining` is `cap - actual` (negative when over), `null` when `cap` is null; `overBudget` is `actual > cap`, `false` when `cap` is null. `totals` covers the lines that have a cap. | ADR 0038's list-gains-totals shape. The per-line amount left is shown on the Dashboard card and the Budgets page, so it is a derived figure the backend owns; the bar width is geometry and stays in the frontend. A line with no cap yet (a budget starting next month) has nothing to total. |
| Spend by category: `GET /api/transactions/spend-by-category?month` returns `{ lines: [{ categoryId, total }], total }`. | Moves the last frontend sum (`SpendByCategoryWidget`, `spend.reduce`) to the backend (ADR 0038). |
| Budgets page: an overview card ("Spent of budgeted" `actual / cap` and "Left" `remaining` from `totals`), then one row per line: category, a bar, `actual / cap`, an "Over budget" chip when `overBudget`. No pace marker, per-day amount or days left. Stopped budgets stay in their collapsed group. | The user dropped pace and per-day figures in the design review; the chip has text, not colour alone. |
| Accounts page: a totals strip (Cash and bank, Invested, Owed on cards, Net worth), then one section per account group with its total, then a muted "Closed" section when "Show closed" is on. Each account is a card (initials avatar, name, institution and type, balance) with a ⋮ menu holding the existing actions (Edit, Close, Delete). The card opens the account page. | Groups answer "where is my money" at a glance; the menu keeps destructive actions one step away from the card's main tap target. |
| Ledger: the month header and the summary as one card split in three (Income, Expenses, Net), then one filter row: the search field (as today), type chips (All, Expenses, Income, Transfers) in place of the type select, Account and Category filters as buttons opening the existing multi-selects, then one card per day, its header above the card ("Today · Sun, Dec 6", net on the right), as on the Activity page (F046) with one row per entry: category initials avatar, description, category · account (plus litres for fuel), payment method, signed amount. Transfers show "from → to" and an unsigned amount. The account page's ledger (`AccountLedger`) uses the same day groups. | Day groups match how statements are read. The type chips put the most used filter one tap away. |
| The Ledger header's split "Add" button (New transaction / New transfer) becomes one **New entry** button that opens the dialog on Expense; the dialog's type toggle reaches Income and Transfer. It is the only add action in the app: the shell has none (ADR 0039). It stays visible at every width, phones included. | The toggle already switches type inside the dialog (F040), so the split menu is a second way to pick the same thing. Keeping it on the Ledger only keeps every other page's header free of an action unrelated to it. |
| New entry dialog (F040): the type as a segmented control at the top, then **Amount first**, Description (F042 suggestions, each showing what it fills: "Fills Groceries · Main Checking · Debit card"), Date, Account, Payment method, Category; notes behind "+ Add notes" unless the entry being edited has notes. Buttons unchanged (Cancel, Add and new, Add). | Amount is the one field every entry needs and the one the user has in mind first. Showing what a suggestion fills tells the user before picking it which fields will change. |
| Recurring page: "N occurrences waiting" block first (Confirm / Dismiss, the dialogs F043 extracts from `PendingOccurrencesWidget`), then a month strip (one cell per day; a mark per active template on its day of month: `+` in teal for income, `−` in rust for a bill; today outlined; text alternative listing each day's templates), then the templates table. No In / Out totals on the strip. | Pending items are the only thing needing action. The strip is drawn from template fields only (day, category type); totals were dropped to keep it a calendar, not a forecast. |
| Dashboard layout: the tile row (Net worth with change, Income this month, Expense this month, Net this month with "Transfers not counted", Waiting to confirm with "Review recurring →"), then Net worth trend, Accounts, Spend by category, Budgets, Investment allocation, Goals, and the upcoming bills widget last. Waiting to confirm is the length of the pending list already loaded. | PRD §6.8. Counting loaded rows is not a derived figure (ADR 0038). |
| Colour carries no meaning alone: amounts keep their sign (+ / −), status uses chips with text, the strip's dots have a text alternative. | WCAG 1.4.1; dark mode and colour-blind users. |

## Backend

### Application
- `application/networth/NetWorthQuery.java`: new `NetWorthChange changeAsOf(LocalDate asOf)` returning `null` per the Decisions table; record `application/networth/NetWorthChange(LocalDate comparedTo, BigDecimal amount, BigDecimal percent)`. Reuses `asOf(date)` for both dates in the same read-only transaction.
- `application/ledger/LedgerQuery.java`: new `LedgerSummary summary(LedgerFilter filter)` (the existing `sumAmountByType` path, no rows loaded); `find` fills `Ledger.dayTotals` (`List<LedgerDayTotal>`) after the cut, from the dates of the returned entries, with one grouped aggregate. With F043's split, computed before the split. New record `application/ledger/LedgerDayTotal(LocalDate date, BigDecimal income, BigDecimal expense, BigDecimal net)`.
- `application/account/AccountGroupTotalsQuery.java` (new): `AccountGroupTotals totals(boolean includeClosed)` from `AccountBalanceQuery` and the holdings' latest snapshot values; record `AccountGroupTotals(BigDecimal cashAndBank, BigDecimal creditCardsOwed, BigDecimal investments)`. Group from `AccountType` (`CHECKING`, `SAVINGS`, `CASH_WALLET` → cash and bank; `CREDIT_CARD`; `INVESTMENT`) in one static method `AccountGroup.of(AccountType)` (`domain/account/AccountGroup.java`, enum).
- `application/budget/BudgetReportQuery.java`: new `BudgetReport reportFor(YearMonth month)` returning `BudgetReport(List<BudgetReportLine> lines, BudgetReportTotals totals)`; `BudgetReportLine` gains `remaining` and `overBudget`. `forMonth` keeps its signature, since `application/report/BudgetsReportGenerator` also reads it.
- `application/transaction/MonthlySpendByCategoryQuery.java`: new `MonthlySpend withTotal(YearMonth month)` returning `MonthlySpend(List<CategorySpend> lines, BigDecimal total)`, `total` summed in `BigDecimal`. `forMonth` keeps its signature for its other callers (`EmergencyFundSuggestionQuery`).
- All reads; no audit entry. Log lines carry counts only (ADR 0011).

### Persistence
- No migration.
- `TransactionRepository.sumAmountByDateAndType(TransactionFilter filter, Set<LocalDate> dates)`: one `group by date, category type` query with the ledger's existing predicates. A statement-count test pins `LedgerQuery.find` at the same count for 1 and 30 days.

### API
- `GET /api/net-worth?asOf`: response becomes `NetWorthResponse` (`date`, `netWorth`, `assets`, `liabilities`, `investments`, `change: { comparedTo, amount, percent } | null`). Additive.
- `GET /api/ledger/summary`: same query parameters and `400`s as `GET /api/ledger`; `200` `LedgerSummaryResponse`.
- `GET /api/ledger`: response gains `dayTotals: [{ date, income, expense, net }]`, and each entry `liters` (a fuel purchase's, else `null`; the row shows it). Additive.
- `GET /api/accounts/totals?includeClosed=false`: `200` `{ cashAndBank, creditCardsOwed, investments }`. Declared before `/{id}` in `AccountController` so `totals` is not read as an id.
- `GET /api/budgets/report?month`: response becomes `{ lines, totals }`. Breaking; the only consumer is this frontend, changed in the same PR.
- `GET /api/transactions/spend-by-category?month`: response becomes `{ lines, total }`. Breaking, same reason.
- Regenerate `frontend/src/api/generated/schema.ts` (`npm run generate-api-types -- --offline`).

## Frontend
- `src/api/netWorth/netWorth.ts` and `netWorthQueries.ts`: `NetWorthResponse` with `change`. `src/api/ledger/`: `getLedgerSummary`, `useLedgerSummary`, `dayTotals` on the ledger type. `src/api/accounts/`: `getAccountTotals`, `useAccountTotals`. `src/api/budgets/`: the report's new shape. `src/api/transactions/`: the spend-by-category shape. MSW handlers and fixtures under `src/mocks` for each, including a net worth with no previous value, a previous value of `0`, and a ledger day cut by the cap.
- `src/features/dashboard/DashboardPage.tsx`: the tile row (`components/KeyFigureTiles.tsx`, new) and the widget order. `SpendByCategoryWidget` reads `total` (the `reduce` goes). A new `BudgetsWidget.tsx` (lines and `remaining` from the report). Existing widgets restyled to the card look.
- `src/features/ledger/LedgerPage.tsx`, `components/LedgerFilters.tsx` (search field, type chips, filter buttons on one row), `components/LedgerTable.tsx` (one card per day with its header above, totals from `dayTotals`, new row layout, the same rows at every width instead of `ResponsiveTable`, per ADR 0039), `components/AccountLedger.tsx` (the same day groups), `components/LedgerSummary.tsx` (one card split in three).
- `src/features/ledger/LedgerPage.tsx`: the split "Add" button becomes one "New entry" button (`AddIcon`, primary) in the header, opening the dialog on Expense; the `presetCategoryId` hand-off keeps working.
- `src/features/ledger/components/EntryDialog.tsx` and the forms it hosts: segmented type control, field order, suggestion captions, collapsed notes. Behaviour and validation unchanged.
- `src/features/accounts/AccountsPage.tsx`: totals strip, group sections, `components/AccountCard.tsx` (new) with the ⋮ menu built from `AccountRowActions`; `lib/accountTypes.ts` gains the group mapping used only for sectioning (no figure).
- `src/features/budgets/BudgetsPage.tsx`, `BudgetVsActualReport.tsx`, `budgetColumns.tsx`: the overview card, the rows, the "Over budget" chip from `overBudget`.
- `src/features/recurringTemplates/RecurringTemplatesPage.tsx`: the pending block (shared confirm / dismiss dialogs, see Dependencies), `components/MonthStrip.tsx` (new), the templates table restyled.
- i18n in `en` and `pt-BR`: `dashboard.tiles.*` ("Net worth" / "Patrimônio líquido", "Income this month" / "Receitas do mês", "Expense this month" / "Despesas do mês", "Net this month" / "Saldo do mês", "Waiting to confirm" / "Aguardando confirmação", "vs {{month}}" / "vs {{month}}"), `ledger.typeChips.*`, `accounts.groups.*` (glossary UI names), `budgets.overview.*`, `budgets.overBudget` ("Over budget" / "Acima do orçamento"), `recurringTemplates.monthStrip.*`. Locale parity test covers them.
- e2e: `dashboard.spec.ts`, `ledger.spec.ts`, `accounts.spec.ts`, `budgets.spec.ts`, `recurring.spec.ts` updated for the new markup and the tiles; geometry-only checks per viewport project (ADR 0019).

## Docs
- [ADR 0038](../../adr/0038-backend-computes-derived-figures.md) and its row in `docs/adr/README.md` (written with this spec).
- `docs/PRD.md` §6.2, §6.4, §6.5, §6.8, §6.16 and §7.2 (written with this spec).
- `GLOSSARY.md`: **Account group** (written with this spec).
- `CODING_STANDARDS.md`: a review item, "A figure shown in the UI that is derived from stored amounts comes from an endpoint; the frontend only formats it and draws it (ADR 0038)."
- `docs/features/README.md`: row and "Status" list.
- CHANGELOG: entry ships with the implementing PR (root CLAUDE.md).

## Non-goals
- A dashboard endpoint returning every tile: each figure belongs to its area's endpoint (ADR 0038).
- A "due soon" tile, or upcoming marks on the Recurring month strip from F043's upcoming occurrences: listed in PRD §9, after F043.
- Pace, per-day amount or days-left figures on Budgets: dropped in the design review.
- In / Out totals on the Recurring month strip.
- Recent categories in the New entry dialog: dropped in the design review.
- A "last entry" note on account cards: dropped in the design review.
- Pagination of the Ledger: the 1,000-row cap stays (F037).
- Redesigning the account page beyond its ledger's day groups, and the product and goal detail pages: they get F044's theme and shell only.

## Open questions
- Resolved: `change` is `null` when the `CHANGE_DATE` series has no point on or before `comparedTo` (opening and closing dates, transactions, transfers, snapshots), so an investment-only user gets a comparison from their first snapshot. An entry back-dated before every opening date therefore starts the series earlier, with a previous value of `0`.
- Whether the Dashboard's Accounts widget should group by account group like the Accounts page or stay a flat list; flat in the Dashboard mock.

## Dependencies
F044 (theme, shell), F010 (net worth), F037 (Ledger, `LedgerQuery`, `summary`), F040 (New entry dialog), F042 (description suggestions), F006 (budget report), F007 (templates, pending occurrences), F012 (Dashboard widgets), F003 / F017 (accounts, institutions). F043 interplay: both add fields to `GET /api/ledger`; `dayTotals` is computed before F043's split; F043's Recurring section rows reuse this slice's row layout when F045 lands first; both need the confirm and dismiss dialogs extracted from `PendingOccurrencesWidget`, and whichever ships first extracts them (`src/features/recurringTemplates/components/ConfirmOccurrenceDialog.tsx`, `DismissOccurrenceDialog.tsx`). Touches without changing behaviour: Reports (F030; `BudgetsReportGenerator` keeps calling `forMonth`) and the emergency fund suggestion (F039).
