# F043 — Recurring Section on the Ledger

## Summary
In month mode, the Ledger (F037) gets a collapsible **Recurring** section above the main list. It gathers everything the viewed month holds from recurring templates (F007): the transactions already confirmed from a template, the pending occurrences waiting for confirmation, and the **upcoming occurrences**, meaning the template months not yet due, which are computed on read and never stored. The point is to see the month's fixed bills and income together, with what is paid and what is still to come, without scanning the whole list.

The link from a transaction to its template already exists (`transactions.recurring_template_version_id`, set when an occurrence is confirmed, PRD §5.7), so every transaction confirmed in the past shows in the section; only hand-entered transactions stay in the main list. Implements PRD §6.5 and §6.16 (both updated with this spec). Product surface: one new query parameter, one new entry field and a new response block on `GET /api/ledger`, a new Ledger section, a recurring icon on rows elsewhere. No migration, no ADR.

## Scope
- Backend: `recurringTemplateId` on every ledger entry (resolved from the transaction's `recurringTemplateVersionId`); a `recurring` query parameter on `GET /api/ledger` that runs catch-up and returns a `recurring` block (pending and upcoming occurrences of the month, filtered like the list); a pure upcoming-occurrence rule in `RecurringOccurrenceGenerator`; `LedgerRecurringSectionQuery` (`application/ledger`); new repository port methods for versions by ids, templates by filter, pending occurrences by due-date range and the sum of the confirmed recurring transactions. No migration.
- Frontend: `RecurringSection` on `LedgerPage` (month mode only), the Dashboard widget's confirm and dismiss dialogs reused (F045 extracted them), a recurring icon on rows in range / all-time mode and on the account page, API types, MSW handlers and fixtures, i18n (en, pt-BR).
- Docs: PRD §6.5 and §6.16, `GLOSSARY.md` (Upcoming occurrence), `docs/features/README.md`.
- Out of scope: see [Non-goals](#non-goals).

## Decisions

| Decision | Why |
|---|---|
| With `recurring=true`, the backend returns the confirmed recurring transactions in the `recurring` block (`recurring.confirmed`), not in `entries`, beside the pending and upcoming rows. Every entry, in either place, also carries `recurringTemplateId`. | The API states what the section holds, so no client has to know the split rule. The confirmed rows still come from the same `LedgerQuery` read, partitioned after the merge and cut, so they get the list's filters, search and 1,000-row cap with no second copy of the filter logic. `recurringTemplateId` drives the recurring icon in range mode and on the account page, where nothing is split. |
| `recurringTemplateId` is resolved by one `RecurringTemplateVersionRepository.findAllByIds(versionIds)` per request over the returned transactions' version ids, inside `LedgerQuery`'s read-only transaction. A transfer, or a transaction without a version id, gets `null`. | One extra statement per request, never one per row (`docs/conventions/performance.md`). The version id stays off the API: the frontend groups by template, not version. |
| The section exists only when the request sends `recurring=true`, which needs `dateFrom` and `dateTo` to be the first and last day of one month; otherwise `400`. The Ledger page sends it in month mode only; range / all-time mode and the account page never do. | A pending or upcoming occurrence belongs to one month; a free range would raise questions (an upcoming row for every future month of all time) with no use behind them. The account page shows a read-only, account-scoped list where Confirm and Dismiss would not fit. |
| With `recurring=true`, the request runs `RecurringOccurrenceCatchUpService.runCatchUp()` first, as `GET /api/recurring-templates/pending` already does. | Without it, a bill whose day passed while the app stayed open would show as upcoming with a past date. Catch-up runs per template in its own transaction (not a single `@Transactional` method), so it cannot share `LedgerQuery`'s read-only transaction: it runs before the reads. |
| **Upcoming rule:** for the viewed month `M`, an upcoming occurrence exists for template `T` when `T` is active, `M` is at or after `T`'s next cycle (`lastGeneratedFor + 1`, or the earliest version's month when `lastGeneratedFor` is null), and a version is effective for `M` (`RecurringTemplateVersion.resolveEffective`). Its amount and day come from that version, and its date is `version.dueDateFor(M)` (day clamped to the month's length). | The same cursor catch-up walks, so a month never shows both a pending and an upcoming row for a template, and a confirmed or dismissed month never comes back (the cursor has moved past it). After catch-up, every row this produces is dated after today or in a future month. A version already scheduled for a later month applies to that month, as in catch-up. |
| Pending occurrences are shown in the month of their due date only. An overdue occurrence from an earlier month stays in that month's section and on the Dashboard widget; it is not carried into the current month. | The section answers "what does this month hold", like every other ledger row; the Dashboard widget already lists every pending occurrence regardless of month. |
| Filters apply to pending and upcoming rows through their template: `accountId` and `categoryId` match the template's; `type` INCOME / EXPENSE matches the template category's type; `type` TRANSFER or any `paymentMethodId` returns no pending or upcoming row (templates have no payment method and never create transfers); `q` matches the template description with the same `lower(unaccent(...)) LIKE` predicate (`TextSearchPredicates`, ADR 0030). | The section follows the same filters and search as the list, by design. Matching in SQL with the shared predicate keeps "cafe" finding "Café" exactly as in the list, instead of a Java normalizer whose accent folding could differ from Postgres `unaccent`. |
| The template's account and category are those of the template now, not of the version: templates keep account and category on the template itself (PRD §5.7), so this is the only value. | No history to resolve. |
| The month's income, expense and net (`summary`) are unchanged: they already count every confirmed transaction, including the recurring ones. Pending and upcoming amounts are never part of them. The same holds for F045's per-day totals (`dayTotals`): computed before the split, a day's total includes the confirmed recurring transactions shown in this section. | Confirmed recurring rows are real transactions, so they stay in the totals; pending and upcoming are not money that moved. Day totals split by section would no longer add up to the month's summary. |
| The 1,000-row cap counts confirmed recurring rows (they come from the capped read, so `entries` plus `recurring.confirmed` never exceed 1,000) and never pending or upcoming rows. | The cap protects the list read; the block is bounded by the number of templates. |
| Section header: "{confirmed} of {total} confirmed", the confirmed total, and "to go", the sum of the pending and upcoming amounts. Income and expense are summed with their sign (income `+`, expense `-`), so the header is a net, like the Ledger's own net. | One line that answers "how much of this month's recurring is done". A net avoids a second pair of income / expense figures already shown in the summary. |
| Both header amounts come from the backend, as `recurring.totals`: `confirmed` (a SQL aggregate over the whole filtered scope, so it includes rows the cap left out) and `toGo` (the pending and upcoming rows). The "x of y" counts are the frontend's, from the rows it holds. | ADR 0038, accepted after this spec was written: the frontend never adds up stored amounts for display, and a total covers its whole scope. |
| Rows are ordered by date ascending (a confirmed row by its transaction date, pending and upcoming by due date), then by description. | A month of bills reads in calendar order; the main list stays newest first. |
| Each row has a status chip (Confirmed / Pending / Upcoming) with text, never colour alone. Confirmed rows have the main list's edit and delete; pending rows have Confirm and Dismiss with the Dashboard widget's dialogs; upcoming rows have no action. | Upcoming rows are computed and cannot be edited; confirming one early is not a supported flow (no occurrence exists yet). |
| The section is collapsible, open by default; the open state is not saved. It is hidden when, after filtering, it has no row. | A hidden empty section avoids an empty box under a payment-method or Transfer filter. |
| A transaction confirmed with a date in another month shows in that month's section, by its transaction date. | It is a ledger row like any other; the month it was due for leaves no trace. |

## Backend

### Domain
- `domain/recurringtemplate/RecurringOccurrenceGenerator.java`: new pure function `static Optional<UpcomingCycle> upcomingFor(boolean active, List<RecurringTemplateVersion> versions, YearMonth lastGeneratedFor, YearMonth month)` and record `UpcomingCycle(YearMonth cycle, RecurringTemplateVersion version, LocalDate dueDate)`. Returns empty when inactive, when there are no versions, when `month` is before the next cycle (`lastGeneratedFor + 1`, or the earliest version month when `lastGeneratedFor` is null) or when no version is effective for `month`. No `today` argument: callers run catch-up first, so the cursor already encodes what is due.
- No change to `Transaction`, `RecurringTemplate`, `PendingRecurringOccurrence`.

### Application
- `application/ledger/Ledger.java`: gains `List<LedgerEntry> recurringConfirmed` (empty unless split), `Map<UUID, UUID> recurringTemplateIdByVersionId` and `BigDecimal recurringConfirmedNet` (zero unless split; from `TransactionRepository.sumRecurringAmountByType`).
- `application/ledger/LedgerQuery.find(LedgerFilter filter, boolean splitRecurring)` (the existing one-argument `find` delegates with `false`): after the merge and cut, collects the non-null `recurringTemplateVersionId` of the transaction entries and resolves them with one `RecurringTemplateVersionRepository.findAllByIds` call. With `splitRecurring`, the transaction entries that have a version id move from `entries` to `recurringConfirmed`, kept in date ascending order, then description; `truncated`, `summary` and, once F045 has landed, `dayTotals` are computed before the split, so none of them changes. Constructor gains that repository.
- `application/ledger/LedgerRecurringSection.java`: record `(List<PendingRow> pending, List<UpcomingRow> upcoming, BigDecimal toGo)`, `toGo` being the signed net of both lists; `PendingRow(UUID occurrenceId, UUID templateId, LocalDate dueDate, BigDecimal amount, String description, UUID categoryId, UUID accountId)`; `UpcomingRow(UUID templateId, LocalDate dueDate, BigDecimal amount, String description, UUID categoryId, UUID accountId)`.
- Since issue #325, `LedgerFilter` holds `accountIds` / `categoryIds` / `paymentMethodIds` sets (empty means no filter, any member matches). The single-id names below (`filter.paymentMethodId() != null`) read as those sets; a selected category set and the set a `type` implies must both match.
- `application/ledger/LedgerRecurringSectionQuery.section(YearMonth month, LedgerFilter filter)`: no class-level transaction. It returns no pending or upcoming row, without reading, when `filter.type() == TRANSFER` or `filter.paymentMethodId() != null` (confirmed rows still come from `LedgerQuery`, filtered like the list). Otherwise:
  1. `catchUpService.runCatchUp()`;
  2. templates matching the filter: `RecurringTemplateRepository.findMatching(RecurringTemplateFilter)` (below), where an INCOME / EXPENSE `type` becomes the set of category ids of that type. Categories are one `CategoryRepository.findAll` read, also used for the sign of `toGo`;
  3. pending: `PendingRecurringOccurrenceRepository.findByDueDateBetween(month.atDay(1), month.atEndOfMonth())`, kept when its template is among the matches; amount from the occurrence's version (`findAllByIds` over their version ids, one read);
  4. upcoming: for each matching template, `RecurringOccurrenceGenerator.upcomingFor(...)` with its versions, loaded in one `RecurringTemplateVersionRepository.findByTemplateIds(templateIds)` read.
  Statement count is fixed for any number of rows (catch-up aside, which is per active template as today). Read-only after catch-up, so no audit entry; catch-up audits its own generation as today.
- `domain/recurringtemplate/RecurringTemplateFilter.java` (in `domain`, because the repository port that takes it is): record `(Set<UUID> accountIds, Set<UUID> categoryIds, Set<UUID> typeCategoryIds, String searchText)`, null or empty meaning no filter.
- Log lines: ids and counts only (ADR 0011), for example the number of pending and upcoming rows returned.
- New exception `application/ledger/LedgerRecurringScopeException` (`400`, type slug derived from the class name, F031), thrown by `LedgerController` when `recurring=true` and the dates are not one whole month. Map it in `PROBLEM_TYPE_MESSAGES` (`docs/conventions/errors.md`).

### Persistence
- No migration and no new table.
- `RecurringTemplateVersionRepository`: `findAllByIds(Collection<UUID>)` and `findByTemplateIds(Collection<UUID>)`.
- `TransactionRepository.sumRecurringAmountByType(TransactionFilter)`: `sumAmountByType` over the rows with a template version only.
- `RecurringTemplateRepository.findMatching(RecurringTemplateFilter)`: Criteria query on `recurring_templates` with the shared `TextSearchPredicates` for `description`.
- `PendingRecurringOccurrenceRepository.findByDueDateBetween(LocalDate from, LocalDate to)`.
- A statement-count test (`LedgerRecurringStatementCountTest`, like `GoalQueriesStatementCountTest`) pins `LedgerQuery.find` plus `LedgerRecurringSectionQuery.section`, with catch-up already done, at a fixed count for 1 and for 20 templates (`docs/conventions/performance.md`).

### API
- `GET /api/ledger`: new optional `recurring` (`boolean`, default `false`).
  - Each entry gains `recurringTemplateId` (`uuid` or `null`), whatever `recurring` is.
  - The response gains `recurring`: `null` unless `recurring=true`; then `{ confirmed: [<LedgerEntryResponse>], pending: [{occurrenceId, templateId, dueDate, amount, description, categoryId, accountId}], upcoming: [{templateId, dueDate, amount, description, categoryId, accountId}], totals: {confirmed, toGo} }`, each list in date order, then description. With `recurring=true`, `entries` holds only the rows not in `recurring.confirmed`.
  - `400` `urn:my-finances:error:ledger-recurring-scope` when `recurring=true` and `dateFrom` / `dateTo` are missing or not the first and last day of one month. Existing `400`s unchanged.
- No change to `/api/recurring-templates/**`: confirm and dismiss keep their endpoints.
- Regenerate `frontend/src/api/generated/schema.ts` (`npm run generate-api-types -- --offline`).

## Frontend
- `src/api/ledger/ledger.ts` and `ledgerQueries.ts`: the `recurring` param, `recurringTemplateId` and the `recurring` block types; the query key includes it. MSW handler and fixtures under `src/mocks`: a month with confirmed, pending and upcoming rows, and one with none.
- The section reuses `ConfirmOccurrenceDialog` and `DismissOccurrenceDialog` (extracted by F045) and the pending row's Dismiss / Confirm pair (`PendingOccurrenceActions`). A confirm refreshes the Ledger through the coarse invalidation (ADR 0016). A dismiss opts out of it (`meta.skipInvalidate`), so `useDismissPendingOccurrence` invalidates the Ledger beside the pending list.
- `src/features/ledger/components/RecurringSection.tsx`: the section per the Decisions table, from the `recurring` block. Its own card with F045's row list at every width (avatar, description, date · category · account, signed amount; ADR 0039), the status chip, the header line and the row actions (confirmed rows reuse the list's edit and delete menu). The title is the collapse toggle (`aria-expanded`). A pending row's buttons take their own line on a phone. A pending or upcoming row's direction is its category's type.
- `src/features/ledger/LedgerPage.tsx`: in month mode, sends `recurring=true` and renders `RecurringSection` from `recurring` above the main list, which renders `entries`. When the section has rows and the list none, the list and its "nothing found" card are left out; "Search all time" stays only while no confirmed row matches. The truncation notice counts both lists. In range / all-time mode no flag is sent and nothing moves.
- `src/features/ledger/components/LedgerTable.tsx`: a small repeat icon with an accessible label ("Recurring"), a badge on the corner of the type icon, when `recurringTemplateId` is set. It shows in range / all-time mode and on the account page (`AccountLedger.tsx`), which never sends `recurring`.
- i18n namespace `ledger` in `en` and `pt-BR`: `recurringSection.*` (title "Recurring" / "Recorrentes", statuses Confirmed / Pending / Upcoming as "Confirmada" / "Pendente" / "Prevista", header line) and `recurringIcon`; the locale parity test covers both. The new error type gets its message in both locales.
- Tests pin a non-UTC zone (`test.env.TZ`), since the section groups by date.

## Docs
- `docs/PRD.md`: §6.5 (the section as a second place to confirm and dismiss) and §6.16 (the Recurring section bullet, with its month-only and account-page scope).
- `GLOSSARY.md`: **Upcoming occurrence**, written with this spec.
- `docs/features/README.md`: row and "Status" list.
- CHANGELOG: entry ships with the implementing PR (root CLAUDE.md).

## Non-goals
- Marking transactions entered by hand as recurring, or matching old ones to templates by date and amount: only the stored link counts.
- A section in range / all-time mode or on the account page: those show the recurring icon on rows instead.
- Confirming an upcoming occurrence early: no occurrence exists until its day; the user can add the transaction by hand.
- Carrying overdue pending occurrences into the current month: they stay in their own month and on the Dashboard widget.
- Saving the section's open or collapsed state.
- Changing the Dashboard "Waiting to confirm" card or the Recurring templates page. F045 restyles both; a "due soon" Dashboard tile and upcoming marks on F045's Recurring month strip build on this feature later (PRD §9).

## Open questions
- Whether an upcoming row should open the template page, for a quick amount change. Not part of v1 unless trivial.

## Dependencies
F037 (Ledger page, `GET /api/ledger`, `LedgerTable`, URL state), F007 (templates, versions, pending occurrences, catch-up, confirm and dismiss endpoints), F012 (`PendingOccurrencesWidget`, whose dialogs are extracted), F040 (New entry dialog used for edit), F045 (when landed first: `dayTotals` on the same response, the ledger row layout, the extracted dialogs; both features add fields to `GET /api/ledger`, so the second to land regenerates `schema.ts` on top of the first), ADR 0030 (`unaccent` search, from F037), F031 (Problem Details), F033 (i18n). Touches without changing behaviour: the Dashboard widget, the Recurring templates page, the account page ledger (only gains the icon).
