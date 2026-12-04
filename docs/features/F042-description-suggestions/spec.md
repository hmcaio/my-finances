# F042 — Description Suggestions

## Summary
The description field of the transaction, plain transfer and recurring template forms suggests descriptions already used. Picking one also fills the fields that usually go with it, taken from the latest matching entry, so a repeated entry needs little more than its amount. Implements PRD §6.1, §6.2 and §6.5.

Suggestions are read from existing transactions and transfers: no new table, no migration, nothing for the user to manage.

## Scope
- Backend: `GET /api/transactions/description-suggestions` and `GET /api/transfers/description-suggestions`.
- Frontend: a shared `DescriptionAutocomplete`, the fill rules of the three forms, and the new field order of the transaction and recurring template forms.
- Docs: PRD §6.1, §6.2, §6.5, §9; features README; `GLOSSARY.md`; `docs/conventions/frontend-components.md`.
- Out of scope: see [Non-goals](#non-goals).

## Decisions

| Decision | Why |
|---|---|
| The list opens once the trimmed input has 1 character, never on focus alone | A list opened on focus would cover the form, above all on a phone |
| Match anywhere in the text, ignoring case and accents | Same behaviour as the Ledger search; prefix-only would miss the second word |
| At most 8 rows, from the whole history, no age cutoff | A yearly bill must still be found |
| One row per description; spellings differing only in case, accents or outer spaces merge, and the latest spelling is shown | Variants are the same entry to the user |
| The row used for filling is the latest one in the selected category, else the latest overall | The user's category choice narrows what "usual" means |
| Descriptions used in the selected category rank first, then by recency; the others stay listed | Hiding them would make a wrong category look like missing history |
| A second line shows the category of the row used for filling, or "From, To" account names for a transfer | The user sees what a pick will do |
| Only an explicit pick fills fields; typed text equal to a suggestion fills nothing, and edit mode never fills | No surprising changes |
| A pick replaces a field that is empty, carried over ("Add and new") or filled by an earlier pick; never one the user chose | With "empty only", the account carried by "Add and new" would never change |
| A choice stays "chosen by the user" when it travels on the entry type toggle; a category preset by the Fuel page counts as chosen | Both express the user's intent for this entry |
| Amount, date, notes, liters, price per liter, km and odometer are never filled | A stale value is easy to save unnoticed |
| The recurring template form suggests from transaction history, not from existing templates | Same shape as a transaction; suggesting templates invites duplicates |
| Trade confirmations and holding-linked (dividend) transactions are excluded, and trade mode offers no suggestions | Their descriptions are product-specific and need data a pick cannot fill |
| The browser filters and ranks the whole list; the endpoints take no query text | No request per keystroke, and typed text never reaches a URL or log (ADR 0011). A server-side search would do both |
| The server returns the 1,000 newest distinct rows (`MAX_SUGGESTIONS` on each query service) | Every save refetches the list, and unique descriptions ("Uber 03/12") would grow it with the history. Uncapped was rejected for that; the cost is that a description unused among the 1,000 newest is no longer suggested |
| Description moves right after Amount (transaction) and to the first field (recurring template) | Filled fields must come after the field that fills them. The transfer form already does |

## Backend

### Domain
- `domain/transaction/TransactionDescriptionSuggestion.java`: record `(String description, UUID categoryId, UUID accountId, UUID paymentMethodId, UUID vehicleId, FuelType fuelType)`; the last two are null outside fuel purchases.
- `domain/transfer/TransferDescriptionSuggestion.java`: record `(String description, UUID fromAccountId, UUID toAccountId)`.
- `TransactionRepository` and `TransferRepository` each gain `findDescriptionSuggestions(int limit)`, newest first (their `Fake*Repository` too).

### Application
- `application/transaction/TransactionDescriptionSuggestionsQuery` and `application/transfer/TransferDescriptionSuggestionsQuery`: `@Service` read-only query objects over the port method, passing `MAX_SUGGESTIONS` (1,000), like `MonthlySpendByCategoryQuery`. No `AuditRecorder` (no write), no new exception, no log line carrying a description.

### Persistence
No migration. One native query per `*JpaRepository`, using `unaccent` (ADR 0030) and PostgreSQL `DISTINCT ON`, read into a Spring Data interface projection (quoted camelCase aliases; `uuid` columns map to `UUID` getters, the fuel type is read as text and mapped with `FuelType.valueOf`):

- Transactions: `where investment_holding_id is null`, `distinct on (lower(unaccent(btrim(description))), category_id)`, ordered inside each group by `date desc, created_at desc, id desc`; the outer query orders by `date desc, created_at desc, id desc` and ends with `LIMIT :limit`.
- Transfers: `where not exists (select 1 from transfer_trade_lines l where l.transfer_id = t.id)`, `distinct on (lower(unaccent(btrim(description))))`, same ordering.
- The fold `lower(unaccent(btrim(...)))` is restated by the `Fake*Repository` and by `normalizeDescription`: change the three together.

### API
- `GET /api/transactions/description-suggestions`: `200` with a JSON array of the record above, newest first, at most 1,000 rows; empty array without history.
- `GET /api/transfers/description-suggestions`: same.
- Both are authenticated by default. Regenerate `frontend/src/api/generated/schema.ts`.

## Frontend

- `src/api/transactions/transactions.ts`, `transactionsQueries.ts` and the `transfers` pair: HTTP function, `useTransactionDescriptionSuggestions()` / `useTransferDescriptionSuggestions()`, keys under the area's `all`. The global invalidation after a mutation keeps them fresh. MSW handlers for both.
- `src/utils/descriptionSuggestions.ts` (pure): normalize (trim, lower case, strip diacritics), filter to rows valid for the form, group by normalized description, pick each group's fill row, rank, limit to 8.
- `src/components/inputs/DescriptionAutocomplete.tsx`: MUI `Autocomplete` with `freeSolo`, `inputValue` bound to the form's description, `value={null}` (so picking the same row twice fires again), a `filterOptions` that returns nothing for a blank input, `maxLength` 150 on the input, and `required`/`autoFocus`/`inputRef` passed through, and `disableClearable`. Fill happens only on `onChange` with reason `selectOption`. While the query is loading or after it fails, the field stays the same `Autocomplete` with no options, so it behaves as a plain text field with no banner (swapping in a `TextField` would remount the input under the user's typing).
- A row's text is the latest spelling, trimmed (the endpoints return it as stored). Recency ranks by the row used for filling.
- Rows offered per form:
  - Transaction: categories of the entry type (Expense or Income).
  - Recurring template: the form's categories (so no fuel category).
  - Transfer: all, in plain mode only. The second line is the From and To account names joined with a comma.

### Fill rules
A field is replaceable when it is empty or the user did not choose it. A value is filled only if the form offers it (an account closed since, or an investment account, is skipped and the field keeps its value).

| Form | Filled |
|---|---|
| Transaction | description, category, account, payment method; vehicle and fuel type when the resulting category is the fuel category and the row is of it |
| Transfer | description, From, To; if the result would make From equal To, neither account changes |
| Recurring template | description, category, account |

A resulting non-fuel category clears the fuel fields, as choosing it by hand does.

### Tracking what the user chose
- Transaction: `features/ledger/lib/entryDraft.ts` records the fields changed through `patchTransaction`; a suggestion is applied by a separate pure function that records nothing. The record starts with every field in edit mode and with the category when preset, and is emptied by `transactionAdded`.
- Entry type toggle: whether the account was chosen travels with the account in `EntryCarry` and the transfer seed.
- Transfer: `features/transfers/lib/transferFormState.ts` (`initialChosen`, `applyTransferSuggestion`) and `useTransferForm` record every field changed through `patch` (only From and To matter); `transferAdded` seeds count as not chosen. `TransferForm` reports `accountChosen` with the carried account (From, or the cash account in trade mode), and `TransferCarry` brings `fromAccountChosen`/`toAccountChosen` back.
- Recurring template: the same in `features/recurringTemplates/recurringTemplateEdit.ts` (`patchRecurringTemplateForm`, `applyRecurringTemplateSuggestion`); `chosen` lives in the add dialog's draft, so Cancel resets it.

### Layout
- `TransactionFormFields.tsx` order: date, amount, description, category, account, payment method, notes, fuel fields.
- `RecurringTemplateCreateFields.tsx` order: description (with `autoFocus`), category, account, amount, day of month.

No new translated strings: category names go through `translateSeedName`.

## Docs
- `docs/PRD.md`: one bullet in §6.1, §6.2 and §6.5, one in §9.
- `GLOSSARY.md`: "Description suggestion".
- `docs/conventions/frontend-components.md`: a `DescriptionAutocomplete` bullet.
- `docs/features/README.md`: row added; removed from "Status" when built.
- No ADR: reuses ADR 0030 and the existing query pattern.
- CHANGELOG entry ships with the implementing PR.

## Non-goals
- Suggestions on the FII dividend dialog or on pending recurring occurrences: neither is a free repeated entry in the same sense.
- Suggestions for additional notes.
- Managing, hiding or pinning suggestions: fix or delete the entry and the suggestion follows.
- Suggesting amounts.
- Editing a recurring template's description (not editable today).

## Open questions
None.

## Resolved during implementation
- Confirmed: a Spring Data interface projection over the native query maps `uuid` columns to `UUID` getters (the `*DescriptionSuggestionsTest` persistence tests read real Postgres rows through it).
- Confirmed: Escape with the suggestion list open closes only the list, not the surrounding dialog. MUI's `useAutocomplete` stops the event's propagation while the popup is open; `EntryDialog.test` presses Escape twice (list, then dialog), and the real dialog behaves the same.
- Found while driving the dev stack: the first field's `autoFocus` (Description here, Amount on the Ledger) does not hold under `npm run dev`. React StrictMode re-runs MUI `FocusTrap`'s open effect, whose cleanup restores focus to the trigger button, so the rerun focuses the dialog root. Every form dialog behaves so on `main` too; production builds run effects once.

## Dependencies
F004 and F005 (the entries read), F007 (the template form), F024 (fuel fields), F037 (`unaccent`), F040 (New entry dialog and "Add and new"). Touches their forms without changing what they save.
