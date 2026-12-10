# F048 — Active and Passive Income

## Summary
Income categories get an **income kind** (active, passive, other), and a Dashboard card shows how much of the expenses passive income covers and how income splits by kind month by month. Dividends are already tracked (F026), but nothing tells money earned by working apart from money received without it.

Implements `PRD §5.1` and `§6.8`. One migration, one new endpoint, two changed ones.

## Scope
- Backend: `Category.incomeKind`, migration, create/update of categories, `GET /api/transactions/income-by-kind`.
- Frontend: kind on the Categories tab, a Dashboard card with its chart, Activity labels, i18n (en, pt-BR).
- Infra: `scripts/seed/dev-seed.sql`.
- Docs: PRD §5.1, §6.3, §6.8, §9, `GLOSSARY.md`, features README (written with this spec).
- Out of scope: see [Non-goals](#non-goals).

## Decisions

| Decision | Why |
|---|---|
| The kind belongs to the category, not to the transaction | One choice per category covers all history. A per-transaction field would add an input to every income entry. |
| Three kinds, `ACTIVE`, `PASSIVE`, `OTHER` | With two, a gift or a refund would inflate one of them. |
| Not versioned: a change reclassifies all past transactions | It corrects a label. Versioning (as for budgets, ADR 0002) would leave the history chart wrong after fixing a mistake. |
| Existing income categories become `ACTIVE`, except the dividend category (`PASSIVE`) and the built-in "Other Income" (`OTHER`) | Most are salary-like and the user fixes the exceptions once. Defaulting to `OTHER` would leave the card empty of active income until every category is edited. |
| The two fixed kinds need no new guard | Both rows are protected, and `CategoryService` already rejects any update of a protected category with `409`. |
| Coverage covers the last 12 full months and all expenses | The current month is partial and would swing the figure. Counting only fixed costs would need a new notion of essential expense. |
| The window starts no earlier than the month of the first transaction (of any type); later empty months count as zero | Same idea as the emergency-fund helper (F039): a new user is not averaged over twelve months. |
| The bars cover 11 full months plus the current one | A dividend received this month should be visible. |
| `percent` is computed from the window sums, one decimal, `HALF_UP` | Dividing the rounded averages would drift. Same precision as the net worth change (F045). |
| Every figure comes from the backend | ADR 0038. |

## Backend

### Domain
- `domain/category/IncomeKind.java`: enum `ACTIVE`, `PASSIVE`, `OTHER`.
- `domain/category/Category.java`: new `incomeKind` field.
  - Invariant (factory and `reconstitute`): non-null if and only if `type == INCOME`.
  - `create(id, name, type, incomeKind)`: a `null` kind on an `INCOME` category becomes `ACTIVE`.
  - `changeIncomeKind(IncomeKind)`: rejects `null`, and any call on an `EXPENSE` category.
  - `toAuditSnapshot()` gains `incomeKind` (`null` for expense).
- `domain/transaction/TransactionRepository.java`: `sumAmountByDateAndCategory(from, to)` (totals per date and category id) and `findEarliestDate()` (`Optional<LocalDate>`).

### Application
- `CategoryService.create(name, type, incomeKind)`: a kind sent for an `EXPENSE` category throws `IncomeKindNotAllowedException` (`400`).
- `CategoryService.rename` becomes `update(id, name, incomeKind)`: a `null` kind keeps the current one; protected categories are rejected as today; a kind for an `EXPENSE` category is `400`. One `recordUpdate` audit entry, same transaction.
- `application/transaction/IncomeByKindQuery.java` (uses the injected `Clock`):
  - `months`: 12 entries, oldest first, ending with the current month: `month`, `active`, `passive`, `other` (`0.00` when empty).
  - `coverage`: window = the 12 months before the current one, minus those before the month of `findEarliestDate()`.
    - `monthsAveraged`: months left in the window.
    - `averagePassive`, `averageExpense`: window sum ÷ `monthsAveraged`, scale 2, `HALF_UP`; `null` when `monthsAveraged` is 0.
    - `percent`: passive sum × 100 ÷ expense sum; `null` when `monthsAveraged` is 0 or the expense sum is 0.
  - Reads: one sum query over both windows, one earliest date, one `categoryRepository.findAll()`. No query per month.

### Persistence
- New migration (next free `V` number, `V29` at the time of writing):
  1. `alter table categories add column income_kind text null check (income_kind in ('ACTIVE','PASSIVE','OTHER'))`.
  2. Backfill: `PASSIVE` where `dividend_category`; `OTHER` where `built_in and type = 'INCOME'`; `ACTIVE` for every other `INCOME` row.
  3. Then add `check ((type = 'INCOME') = (income_kind is not null))`.
- `CategoryJpaEntity` and `CategoryRepositoryAdapter` map the column.
- `scripts/seed/dev-seed.sql`: its direct `insert into categories` sets `income_kind` (`ACTIVE` for Salary and Freelance), plus one `PASSIVE` category with a few transactions so the card has something to show.

### API
- `CategoryResponse` gains `incomeKind` (nullable).
- `POST /api/categories`: optional `incomeKind`. `400` `urn:my-finances:error:income-kind-not-allowed` on an expense category.
- `PATCH /api/categories/{id}`: `name` stays required, optional `incomeKind`. Same `400`; `404` and `409` unchanged.
- `GET /api/transactions/income-by-kind` (no parameters): `200` `{ months: [{ month, active, passive, other }], coverage: { monthsAveraged, averagePassive, averageExpense, percent } }`.
- Regenerate `frontend/src/api/generated/schema.ts`.

## Frontend
- `src/api/categories/categories.ts` and `categoriesQueries.ts`: `incomeKind` on the type, create and update.
- `src/features/categories/CategoriesPage.tsx`:
  - Income rows show the kind under the name, protected rows included.
  - Inline edit of an income row shows a kind select beside the name.
  - The add dialog shows the kind select only when the type is Income, preselected Active.
- Onboarding and `StarterCategoriesPrompt`: no change (the backend default applies).
- `src/api/core/apiError.ts` and `errors.json`: the new problem type.
- `src/api/transactions/`: `useIncomeByKind()` and its HTTP function.
- `src/features/dashboard/IncomeKindWidget.tsx` (new), placed in `DashboardPage.tsx` between the overview grid and `GoalsWidget`:
  - Renders nothing while every month has zero income. Skeleton and load failure as in `GoalsWidget`.
  - Headline: coverage `percent`, then "average passive X / month vs average expenses Y / month".
  - `percent` null: "—" with "no full month yet" (`monthsAveraged` 0) or "no expenses in the period".
  - A note that only income received and logged counts.
- `src/features/dashboard/components/IncomeKindChart.tsx` (new): hand-drawn SVG stacked bars following `docs/conventions/frontend-charts.md` (`ChartSvg`, `YGrid`, `fitChartSize`). Legend, per-month `<title>` tooltip with the three amounts, current month faded and labelled partial, month labels thinned on a phone.
- `src/features/activity/lib/`: label for `CATEGORY.incomeKind` and translated enum values (`fieldLabels.ts`, `fieldFormats.ts`, `activityDiff.ts`).
- `src/mocks/handlers/categories.ts`, the mock store, and a handler for the new endpoint.
- i18n (en, pt-BR) in `categories.json`, `dashboard.json`, `activity.json`.

## Docs
PRD, `GLOSSARY.md` and the features README were written with this spec. The implementing PR removes F048 from the "Status" list and adds the CHANGELOG entry. If F047 (in-app help) has shipped by then, its Dashboard and Categories articles get the new behaviour in both languages.

## Non-goals
- Breakdown of passive income by category or ticker, or a page of its own: later, if the card proves too thin (PRD §9).
- Reports split by income kind: PRD §9.
- Link to a retirement goal's desired income: PRD §9.
- New onboarding suggestions or a kind picker there: PRD §9.
- Counting interest that accrues inside a snapshot value: it would be computed investment return (PRD §3).
- A trend or comparison with the previous period.

## Open questions
None.

## Dependencies
F002 (categories), F012 and F045 (Dashboard), F025 (audit log), F026 (dividend category).
