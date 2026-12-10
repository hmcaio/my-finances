# F048 — Action Plan

**Depends on**: F002, F012, F025, F026, F045 (all built).

Branch `feature/f048-income-kind`. Backend first: the response shapes must exist before the frontend can consume them.

## Phase 1 — Backend: income kind on categories
- [ ] Test first: `Category` requires a kind exactly for income; create defaults to `ACTIVE`; `changeIncomeKind` rejects `null` and expense categories; the audit snapshot carries the kind.
- [ ] Implement `domain/category/IncomeKind.java` and `Category.java`.
- [ ] Test first: create with a kind on an expense category is rejected; update keeps the kind when omitted, changes it when sent, rejects protected categories; one audit entry.
- [ ] Implement `CategoryService.create`/`update` and `IncomeKindNotAllowedException`.
- [ ] Migration `V<next>__category_income_kind.sql` with its migration test (dividend, built-in income, other income, expense rows); map the column in the JPA entity and adapter; fix test fixtures that insert categories by SQL.
- [ ] REST: `incomeKind` on `CategoryResponse`, `POST` and `PATCH`; controller tests for `201`, `200`, `400`, `409`.
- [ ] `scripts/seed/dev-seed.sql`: kinds, one passive category with transactions (`DevSeedScriptTest` green).

## Phase 2 — Backend: income by kind
- [ ] Test first, `IncomeByKindQuery` with a fixed clock: 12 months oldest first with zeros; current month in the bars but not in coverage; window clipped at the first transaction's month; later empty months count; transfers excluded; no transaction gives `monthsAveraged` 0 and nulls; no expense gives `percent` null; passive above expense gives more than 100.
- [ ] Implement `application/transaction/IncomeByKindQuery.java`, the two `TransactionRepository` methods, their adapter and fake.
- [ ] REST: `GET /api/transactions/income-by-kind` with its test; regenerate `schema.ts`.
- [ ] `./gradlew spotlessApply` then `scripts/verify.sh backend` (Docker running).

## Phase 3 — Frontend: Categories and Activity
- [ ] Test first: kind shown on income rows, edited inline, picked in the add dialog for income only; Activity shows a translated kind change.
- [ ] Implement `CategoriesPage.tsx`, the API module, `apiError.ts`, Activity labels, MSW handler, i18n.

## Phase 4 — Frontend: Dashboard card
- [ ] Test first: hidden without income; coverage and averages shown; both "—" reasons; partial month marked; load failure with retry.
- [ ] Implement `IncomeKindWidget.tsx`, `IncomeKindChart.tsx`, the query hook, MSW handler, i18n; place it in `DashboardPage.tsx`.
- [ ] `scripts/verify.sh frontend`.

## Phase 5 — Docs
- [ ] `docs/features/README.md`: row matches what was built, F048 removed from "Status"; CHANGELOG entry.
- [ ] Help articles for Dashboard and Categories, if F047 has shipped.

## Verification
- [ ] Migrate a database with income categories and transactions: Dividends reads Passive, Other Income reads Other, the rest Active; Ledger totals and reports unchanged.
- [ ] Change a category with past entries to Passive: bars and coverage change for past months, and Activity shows the change.
- [ ] Create an income category: Active is preselected. Create an expense category: no kind select.
- [ ] Protected rows show their kind and offer no edit; `PATCH` on one returns `409`.
- [ ] `POST` an expense category with a kind returns `400` `income-kind-not-allowed`.
- [ ] Fresh install: no card. Income only in the current month: card with "—" and "no full month yet".
- [ ] Card and chart fit at 360 px, in light and dark, in both languages.
- [ ] `scripts/verify.sh backend frontend` all green; `npm run e2e`.
