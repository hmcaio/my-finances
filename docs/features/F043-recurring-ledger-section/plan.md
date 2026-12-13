# F043 — Action Plan

**Depends on**: F037, F007, F012 (all built). No ADR. Can land before or after F045; see the spec's Dependencies for what changes with the order.

Branch `feature/f043-recurring-ledger-section`. Backend first: the entry field and the `recurring` block must exist before the frontend has anything to consume. PRD §6.5 / §6.16 and `GLOSSARY.md` were updated with the spec.

## Phase 1 — Backend: template id on entries
- [x] Test first: `LedgerQuery.find` returns `recurringTemplateIdByVersionId` covering every confirmed-from-template transaction; a hand-entered transaction and a transfer resolve to no template; a version of a stopped template still resolves. With `splitRecurring`, those transactions are in `recurringConfirmed` (date ascending) and not in `entries`, while `summary`, `truncated` and (if F045 has landed) `dayTotals` equal the unsplit result; without it nothing moves.
- [x] `RecurringTemplateVersionRepository.findAllByIds` (port + adapter + adapter test); `Ledger` gains the map and `recurringConfirmed`; `LedgerQuery` resolves the map in one call and splits on request.
- [x] `LedgerEntryResponse.recurringTemplateId`; controller test for a confirmed occurrence's row and a plain row.

## Phase 2 — Backend: the recurring block
- [x] Test first, `RecurringOccurrenceGenerator.upcomingFor`: inactive → empty; no versions → empty; month before the next cycle → empty; month equal to `lastGeneratedFor + 1` → present with that month's version; null `lastGeneratedFor` → starts at the earliest version month; a version effective from a later month applies from that month; day 31 in February clamps to the 28th / 29th.
- [x] Implement `upcomingFor` and `UpcomingCycle`.
- [x] Port methods with adapter tests: `RecurringTemplateRepository.findMatching(RecurringTemplateFilter)` (account, category, category set, accent- and case-insensitive description via `TextSearchPredicates`), `RecurringTemplateVersionRepository.findByTemplateIds`, `PendingRecurringOccurrenceRepository.findByDueDateBetween`.
- [x] Test first, `LedgerRecurringSectionQuery.section` (fixed `Clock`, `-Duser.timezone=America/Sao_Paulo`): catch-up runs first (a day passed today becomes pending, not upcoming); pending of the month only (an earlier month's overdue one excluded); upcoming for templates not yet due; a confirmed month and a dismissed month produce no row; filters by account, category, INCOME / EXPENSE type and search ("cafe" finds "Café"); TRANSFER type or a payment method returns no pending or upcoming row without reading; rows sorted by date, then description.
- [x] Implement `LedgerRecurringSection`, `RecurringTemplateFilter`, `LedgerRecurringSectionQuery`.
- [x] REST: `recurring` param on `GET /api/ledger`, `LedgerRecurringScopeException` (`400` when the dates are not one whole month), the `recurring` response block (`confirmed`, `pending`, `upcoming`), `entries` without the confirmed recurring rows when the flag is set; controller tests for `200` with and without the flag and for each `400` cause. Regenerate `frontend/src/api/generated/schema.ts`.
- [x] Statement-count test: `LedgerQuery.find` + `LedgerRecurringSectionQuery.section` (catch-up done) at the same count for 1 and 20 templates.
- [x] `./gradlew spotlessApply` then `scripts/verify.sh backend` (Docker running).

## Phase 3 — Frontend
- [x] Extract `ConfirmOccurrenceDialog` and `DismissOccurrenceDialog` from `PendingOccurrencesWidget.tsx`, unless F045 already did; its existing tests pass unchanged. (F045 did: nothing to extract.)
- [x] API: `recurring` param, `recurringTemplateId` and the block in `src/api/ledger/ledger.ts` / `ledgerQueries.ts`; MSW handler and fixtures (a month with all three kinds; one with none).
- [x] Test first, `RecurringSection`: rows in date order with status chips; header counts and net totals; confirmed rows edit / delete, pending rows confirm / dismiss, upcoming rows no action; collapse toggle with `aria-expanded`; hidden when empty.
- [x] Implement `src/features/ledger/components/RecurringSection.tsx`.
- [x] Test first, `LedgerPage`: month mode sends `recurring=true`, renders the section from `recurring` and the main list from `entries`, and keeps the summary unchanged; range / all-time mode sends no flag, keeps the rows in the list with the recurring icon; the account page shows the icon and no section.
- [x] Implement the `LedgerPage`, `LedgerTable` and `AccountLedger` changes; i18n keys in `en` and `pt-BR`; the new error type in `PROBLEM_TYPE_MESSAGES`.
- [x] `scripts/verify.sh frontend`.

## Phase 4 — Docs
- [x] `docs/features/README.md` row verified against what was built, and F043 removed from its "Status" list.
- [x] `CHANGELOG.md` entry under `[Unreleased]` (`docs/conventions/release.md`).

## Verification
- [ ] On the dev seed (`scripts/seed-dev.sh`: four templates, confirmed through last month), open last month in the Ledger: the Recurring section lists the four confirmed rows, none of them is in the main list, and income / expense / net match the values before the change.
- [ ] Open the current month: templates whose day has passed show as Pending with Confirm / Dismiss, the others as Upcoming.
- [ ] Confirm a pending row from the section: it becomes Confirmed in place, the Dashboard widget no longer lists it, the summary changes by its amount.
- [ ] Dismiss a pending row: it disappears and does not come back as Upcoming after a reload.
- [ ] Go to next month: every active template shows as Upcoming; the previous month's overdue pending occurrence is not there.
- [ ] Filter by an account, a category, Income, then search part of a template description without its accents: the section narrows like the list. Pick a payment method or the Transfer type: pending and upcoming rows disappear, and the section hides when nothing is left.
- [ ] Switch to a custom range: no section; recurring rows are in the list with the recurring icon. Open an account page: the icon, no section.
- [ ] `GET /api/ledger?recurring=true&dateFrom=2026-10-01&dateTo=2026-10-15` → `400` with type `urn:my-finances:error:ledger-recurring-scope`.
- [ ] Phone viewport: the section renders as cards and the collapse toggle works.
- [ ] `scripts/verify.sh backend frontend e2e` (Docker running) all green.
