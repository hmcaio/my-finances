# F042 — Action Plan

**Depends on**: F004, F005, F007, F024, F037, F040. No ADR.

Branch `feature/f042-description-suggestions`. Backend first: the response shape must exist before the forms can consume it.

## Phase 1 — Backend: suggestion queries
- [x] Test first (integration, both repositories): one row per description and category (transfers: per description); case, accent and outer-space variants merge into the latest; newest first; holding-linked transactions and trade confirmations excluded; empty history gives an empty list.
- [x] Implement the two records, port methods, fakes, native queries and adapters.
- [x] Add the two query services.
- [x] REST: `GET /api/transactions/description-suggestions` and `GET /api/transfers/description-suggestions`, controller tests for `200` and `401`; regenerate `frontend/src/api/generated/schema.ts`.
- [x] `./gradlew spotlessApply` then `scripts/verify.sh backend` (Docker running).

## Phase 2 — Frontend: suggestion list
- [x] Test first: `utils/descriptionSuggestions` (blank input gives nothing, match anywhere ignoring case and accents, grouping, fill row by selected category, ranking, limit 8, type filtering).
- [x] Implement it, the API functions, query hooks and MSW handlers.
- [x] Test first, then implement `components/inputs/DescriptionAutocomplete.tsx`: typing new text, picking by mouse and keyboard, picking the same row twice, Enter on typed text submits the form without filling, `maxLength`, failed query leaves a working field, Escape inside a dialog.

## Phase 3 — Frontend: forms
- [x] Test first: transaction fill rules (replaceable and chosen fields, preset category, "Add and new", type toggle, edit mode, fuel and non-fuel category, closed account).
- [x] Implement them in `entryDraft.ts`/`useEntryDraft.ts`; use the component in `TransactionFormFields.tsx` and move description after amount.
- [ ] Test first: transfer fill rules (From/To replaceable and chosen, From equal To, trade mode has no list, edit mode, "Add and new").
- [ ] Implement them in `transferFormState.ts`, `useTransferForm.ts` and `TransferCommonFields.tsx`.
- [ ] Test first: recurring template fill rules and reset on Cancel.
- [ ] Implement them; move description first in `RecurringTemplateCreateFields.tsx`.
- [ ] Update existing unit and e2e tests that find description as a textbox (it becomes a `combobox`) or find selects by position.
- [ ] `scripts/verify.sh frontend`.

## Phase 4 — Docs
- [ ] `GLOSSARY.md` term; `docs/conventions/frontend-components.md` bullet.
- [ ] `CHANGELOG.md` entry under `[Unreleased]`.
- [ ] `docs/features/README.md` row verified against what was built, and F042 removed from its "Status" list.

## Verification
- [ ] Add an expense, then type one letter of its description in a new one -> the row appears with its category; picking it fills category, account and payment method, and amount stays empty.
- [ ] Choose an account by hand, then pick a suggestion -> the account stays.
- [ ] "Add and new", then pick a suggestion with another account -> the account changes.
- [ ] Pick a fuel purchase -> vehicle and fuel type filled, liters and price empty.
- [ ] Type a new description and press Enter on a complete form -> saved as typed.
- [ ] Pick a suggestion whose account was closed -> the account field keeps its value.
- [ ] Transfer: pick a suggestion -> From and To filled; switch to trade confirmation -> no list.
- [ ] Recurring template: pick a suggestion -> category and account filled.
- [ ] Edit a transaction and pick a suggestion -> only the description changes.
- [ ] On a 360px screen the list does not push the form off screen and the dialog actions stay reachable.
- [ ] `scripts/verify.sh backend frontend e2e` all green.
