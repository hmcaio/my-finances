# F049 — Action Plan

**Depends on**: F044, F045, F046 (all built). See [ADR 0038](../../adr/0038-backend-computes-derived-figures.md) and [ADR 0039](../../adr/0039-navigation-sidebar-rail-and-phone-tab-bar.md).

Branch `feature/f049-remaining-pages`. Backend first: the product page's tiles and chart and the allocation editor read the two new figures (ADR 0038). Then the dialog shells, since every page below opens dialogs through them; then the pages, each independent of the others.

## Phase 0 — Decision record
- [ ] The PRD sections and F029's line are written with this spec; nothing more to record.

## Phase 1 — Backend: figures
- [ ] Test first, `InvestmentValueSeriesQuery.series`: `contributedToDate` starts from buys, sells and opening positions dated before `from`; it adds each month's `contributed`; a product with no history stays `0`; for every month the products' `contributedToDate` sum equals `total`'s.
- [ ] Implement `SeriesPoint.contributedToDate` and `SeriesPointResponse`; controller test asserts the field.
- [ ] Test first, `GoalAllocationCapacityQuery`: a product no other goal allocates is `100.00`; another goal's 60% leaves `40.00`; an archived goal's share is ignored; this goal's own share is ignored; over-allocation floors at `0`; unknown goal `404`; ordered by product name.
- [ ] Implement it; `GET /api/goals/{id}/allocation-capacity` in `GoalAllocationController`; controller test (`200`, `404`).
- [ ] Regenerate `frontend/src/api/generated/schema.ts`.
- [ ] `./gradlew spotlessApply` then `scripts/verify.sh backend` (Docker running).

## Phase 2 — Frontend: API layer
- [ ] `contributedToDate` on the series point type and fixtures; `getGoalAllocationCapacity`, `useGoalAllocationCapacity`, MSW handler and fixture.

## Phase 3 — Frontend: dialog shells
- [ ] Test first, `ResponsiveDialog` / `FormDialogPane`: the ✕ button calls `onClose` and is disabled while busy; from `sm` the hint sits in the action row; below `sm` the dialog is full screen and the hint ends the body.
- [ ] Implement the shell restyle.
- [ ] Test first, `ConfirmDialog`: `consequence` renders under the body; `danger` styles the confirm button; it never goes full screen.
- [ ] Implement it; wire the four consequence sentences (Delete account, Close account, Close holding, Delete goal) and the institution delete confirm.
- [ ] Test first, `ResponsiveFilterBar` below `sm`: the button opens a bottom drawer with the filters, Clear resets them, Done closes it; the count shows on the button.
- [ ] Implement the bottom sheet.
- [ ] Move every listed bare `ResponsiveDialog` form onto `FormDialog`; their existing tests stay green (or, for `StarterCategoriesPrompt` and `TargetHelperDialog`, compose `FormDialogSections` if `FormDialog` does not fit, per the open question).

## Phase 4 — Frontend: dialogs with their own layout
- [ ] Test first, trade lines (`TradeDialog` and New entry's trade mode): header fields first; one card per line with the Buy / Sell control; "Close this holding" only on SELL; "+ Add line" adds a card; the strip reads "You pay from …" or "You receive in …" by direction; the request is unchanged.
- [ ] Implement `TradeLinesFields`, `TradeAccountFields`, `TransferForm`.
- [ ] Test first, `GoalForm`: four section headings in order; Suggest a target and Suggest from history still fill their fields. `TargetHelperDialog`: tabs switch helpers; the result card shows the emergency-fund suggestion from the backend and the retirement figure from the typed values, as today; "Use this target" fills the target.
- [ ] Implement them.
- [ ] Test first, `RegisterDividendDialog`: amount field first; a ticker with one open holding picks it and labels it "Its only holding"; with two the user picks.
- [ ] Implement it.
- [ ] Test first, `AccountTypeTiles`: five tiles as a radio group, arrow keys move the choice, Investment hides the opening balance fields; onboarding's button reads "Next · Categories" and sends the same request.
- [ ] Implement `AccountTypeTiles` in `AccountCreateForm`; onboarding button text.

## Phase 5 — Frontend: detail pages
- [ ] `DetailHeader` (title, subtitle, chips, ⋮ menu) with its test.
- [ ] Test first, `AccountDetailPage`: Balance / Owed / Invested labels by type; opening balance tile absent on `INVESTMENT`; Closed on only when closed; products listed with "Needs snapshot" chips; month read from and written to `?month=`; no summary strip on `INVESTMENT`; delete navigates to `/accounts`.
- [ ] Implement it.
- [ ] Test first, `InvestmentProductDetailPage`: tiles from the latest series point; "Allocated to" chips link to goals; tabs follow `?tab=`; Overview chart draws value and contributed to date, "Show table" reveals the table; Holdings cards with Buy / Sell on open holdings only and the opening position block; Snapshots account chips follow `?holding=`; delete navigates to `/investments?tab=products`.
- [ ] Implement it, with `ValueOverTimeChart` split out of `InvestmentValueChart` (Investments page unchanged).
- [ ] Test first, `GoalDetailPage`: hero values, chip and status line; returns as three labelled values; Delete confirms then navigates to `/goals`; `GoalAllocationEditor` shows "Available" from the capacity endpoint and the unassigned preview as the share is typed, and no longer reads `useGoals`.
- [ ] Implement `GoalHeroCard`, the header and the editor change.
- [ ] Test first, snapshot sheet: groups per account with the "{k} of {n} needs a snapshot" header; flagged rows first; Enter follows the new order; the bar counts filled rows and saves; a rejected save keeps the typed values and marks the rows (unchanged).
- [ ] Implement `SnapshotSheetGroups`, `SnapshotSheetBar`, the header date.
- [ ] i18n keys in `en` and `pt-BR`; e2e specs updated.
- [ ] `scripts/verify.sh frontend e2e`.

## Phase 6 — Docs
- [ ] `docs/features/README.md` row verified against what was built, and F049 removed from its "Status" list.
- [ ] `CHANGELOG.md` entry under `[Unreleased]` (`docs/conventions/release.md`).

## Verification
- [ ] Account page on the dev seed: a checking account shows Balance and Opening balance; a credit card shows Owed; the brokerage shows Invested equal to the sum of its products' latest values, no summary strip, and its products with "Needs snapshot" where flagged. Change month, reload: the month stays.
- [ ] Delete an account with no history from its page: the Accounts page opens with the notification; the confirm showed "Past net worth will change." when it had an opening balance.
- [ ] Product page: Contributed to date equals the Investments page's total contributed when the product is the only one; switch tabs and reload: the tab stays; Buy from a holding card opens the trade dialog with that holding's account.
- [ ] Goal page: Available on a product another goal holds at 60% reads 40%; typing 5.85 shows 34.15% unassigned; Delete the goal: Goals opens and the product's capacity is back to 100%.
- [ ] Snapshot sheet: flagged rows first in each account; fill two rows: the bar reads "2 of {n} filled"; Save records both.
- [ ] Onboarding on an empty database: pick Investment: the opening balance fields go; pick Checking and finish: the account exists with its opening balance.
- [ ] Trade dialog: two BUY lines show "You pay from {cash account}"; a SELL line shows "Close this holding"; the saved trade matches the old dialog's.
- [ ] Register dividend for a ticker with one holding: the holding is already picked.
- [ ] Delete an institution: a confirm opens first; an institution in use is still refused.
- [ ] Phone width: a tall form dialog keeps its action bar on screen; the Activity filters open as a bottom sheet; the snapshot bar sits above the tab bar.
- [ ] Desktop, tablet and phone widths in dark mode: pages and dialogs match `mocks/*-desktop.png`, `*-tablet.png`, `*-mobile.png`; spot-check light mode on the account, product and goal pages.
- [ ] `scripts/verify.sh backend frontend e2e` (Docker running) all green.
