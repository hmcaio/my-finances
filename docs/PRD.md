# My Finances — PRD

**Contents**

- [1. Overview](#1-overview)
- [2. Goals](#2-goals)
- [3. Non-Goals](#3-non-goals)
- [4. Users](#4-users)
- [5. Data Model](#5-data-model)
  - [5.1 Category](#51-category)
  - [5.2 Payment Method](#52-payment-method)
  - [5.3 Transaction](#53-transaction)
  - [5.4 Account](#54-account)
  - [5.5 Transfer](#55-transfer)
  - [5.6 Budget (versioned)](#56-budget-versioned)
  - [5.7 Recurring Template (versioned)](#57-recurring-template-versioned)
  - [5.8 Investment Category, Sub-category, Product, Holding & Snapshot (manual valuation)](#58-investment-category-sub-category-product-holding--snapshot-manual-valuation)
  - [5.9 Net Worth (computed, not stored)](#59-net-worth-computed-not-stored)
  - [5.10 Institution](#510-institution)
  - [5.11 Vehicle & Fuel Details](#511-vehicle--fuel-details)
  - [5.12 Audit Log Entry](#512-audit-log-entry)
  - [5.13 Investment Segment, Allocation Plan & FII Dividends](#513-investment-segment-allocation-plan--fii-dividends)
  - [5.14 Investment Split](#514-investment-split)
  - [5.15 Investment Opening Position](#515-investment-opening-position)
  - [5.16 Goal & Goal Allocation](#516-goal--goal-allocation)
- [6. Functional Requirements](#6-functional-requirements)
  - [6.1 Transactions](#61-transactions)
  - [6.2 Accounts & Transfers](#62-accounts--transfers)
  - [6.3 Categories & Payment Methods](#63-categories--payment-methods)
  - [6.4 Budgets](#64-budgets)
  - [6.5 Recurring Templates](#65-recurring-templates)
  - [6.6 Investments](#66-investments)
  - [6.7 Onboarding](#67-onboarding)
  - [6.8 Dashboard](#68-dashboard)
  - [6.9 Reports](#69-reports)
  - [6.10 Institutions](#610-institutions)
  - [6.11 Fuel Tracking](#611-fuel-tracking)
  - [6.12 Activity Log](#612-activity-log)
  - [6.13 FII Portfolio](#613-fii-portfolio)
  - [6.14 Language / Localization](#614-language--localization)
  - [6.15 Authentication](#615-authentication)
  - [6.16 Ledger](#616-ledger)
  - [6.17 Goals](#617-goals)
  - [6.18 Navigation & Appearance](#618-navigation--appearance)
  - [6.19 In-App Help](#619-in-app-help)
- [7. Technical Design](#7-technical-design)
  - [7.1 Stack](#71-stack)
  - [7.2 Architecture & Methodology](#72-architecture--methodology)
  - [7.3 Deployment/Runtime](#73-deploymentruntime)
- [8. Open Implementation Details (not blocking, decide during build)](#8-open-implementation-details-not-blocking-decide-during-build)
- [9. Future Directions (explicitly out of scope for v1)](#9-future-directions-explicitly-out-of-scope-for-v1)

## 1. Overview

A local, single-user web application for tracking daily transactions across named financial accounts, enforcing category budgets, and computing net worth (assets − liabilities + investments). Manual data entry only — no bank sync/aggregation integration in this version.

Each transaction belongs to a specific account (e.g. "Itaú Checking", "Nubank Credit Card"). Asset accounts (checking, savings, cash) hold money you have; credit card accounts track money you owe, which increases when you spend on them. Paying a credit card statement is a **transfer** between accounts, not a new expense — this is what keeps spend and debt correctly separated instead of double-counting. Investment accounts are accounts too: buying or selling an investment is a transfer between a cash account and an investment account, and the investment side is valued by manual snapshots.

Designed for solo use today, with a data model that can extend to household/multi-user later without a rewrite (not built now — noted as a future direction).

## 2. Goals

- Log income and expense transactions by category, each tied to a specific account.
- Enforce monthly per-category budget caps with visibility into actual vs. budget.
- Track net worth as (asset account balances − credit card liabilities) + investment balances.
- Move money between accounts via transfers (e.g. paying a credit card from checking) without it counting as spend.
- Reduce repetitive entry for recurring bills/income via versioned templates.
- Single dashboard surfacing spend, budget status, account balances, net worth trend, and upcoming recurring items.

## 3. Non-Goals

- No bank/card auto-sync — manual entry / CSV import only, and CSV import is a stretch goal, not required for v1.
- No multi-currency support — single currency only.
- No *computed* investment math: a buy/sell records its quantity, unit price and taxes as plain data (§5.5), but nothing price-derived is computed from them — no live or computed market prices, no automatic gain/loss calculation. Investment values are always manually entered as snapshots (§5.8). Running totals of plain recorded fields — cotas held and amount contributed per FII product (§5.13) — are sums of `quantity`/`amount`, the same computed-not-stored style as §5.8's existing monthly `units`/`contributed` value-series fields, not a price-derived valuation, so they stay outside this non-goal. An opening position (§5.15) is likewise plain recorded data (a quantity and an average unit price), not a computed valuation. Goal projections (§5.16) compound only assumptions the user types (a planned contribution and three real return rates) on top of a manually entered snapshot value: nothing is derived from prices or market data, and they are presented as estimates, so they stay outside this non-goal ([ADR 0034](adr/0034-goals-as-allocation-and-deterministic-projection.md)). A goal's current-pace line and contribution suggestion (§5.16) are plain arithmetic on recorded snapshot values and recorded buys, in the same running-sums style as above; no return, gain or loss is derived from them ([ADR 0035](adr/0035-goal-estimates-from-history.md)).
- No manual physical assets (real estate, vehicles) in net worth — the `Vehicle` entity introduced for fuel-transaction tracking (§5.11) is a plain label for grouping fuel purchases, not a valued asset counted in net worth.
- No user-editable fuel types — Etanol, Etanol aditivado, Gasolina and Gasolina aditivada are a fixed list (§5.11); adding others (e.g. electric) is a future direction (§9).
- No multi-user accounts or per-user data scoping — a single shared credential gates access (§6.15), the app remains single-user (§4), and the network it's reachable on (localhost, LAN, a private overlay network, a VPS) is an environment-level choice, not something the app models or depends on (§7.1, [ADR 0029](adr/0029-session-auth-and-generic-network-binding.md)).
- No automatic bank statement reconciliation/matching — account balances are whatever the logged transactions and transfers compute to; there is no import-and-match step.
- No interest/fee accrual modeling on credit card liabilities — the balance owed only reflects logged expenses and payment transfers, not statement interest or fees.
- No loan amortization schedules — only checking/savings/cash/credit-card/investment account types are modeled (see §5.4); a general "loan" account type is a future direction.
- No dividend yield or any price-derived return calculation for FIIs (§5.13) — no per-cota market price is tracked (§3), only each holding's latest snapshot total value.
- No rebalance-suggestion amounts (how much to buy/sell to hit the allocation plan's target) — the FII page (§6.13) only compares target vs. actual percentages.
- No scheduled or emailed report generation, and reports (§6.9) are not a backup/disaster-recovery mechanism — generation is on-demand and user-triggered only, consistent with the app not running continuously (§7.3); real backups are F018's job.
- No UI language beyond English and Brazilian Portuguese (pt-BR, §6.14) — a third language is a future direction (§9).
- No per-request or multi-user locale — the UI language is a single client-side preference (no backend involvement, consistent with the single-user scope above); the backend itself never sends translatable text regardless (ADR 0011, ADR 0026).
- No currency symbol introduced by the UI language toggle (§6.14) — amounts stay symbol-less in both languages, consistent with the single-currency stance above.
- No user customization of Payment Method, Investment Category/Sub-category, or Investment Segment (§5.2, §5.8, §5.13) — all four are fixed, migration-seeded reference lists with no create/rename/delete of any kind ([ADR 0028](adr/0028-fixed-taxonomy-values-and-onboarding-seeded-categories.md)); unlike Category (§5.1), none of these is treated as personal data. Reintroducing customization if a real gap in a fixed list appears is a future direction (§9).

## 4. Users

Single user (the app's owner). Household/multi-user support is a possible future direction; the schema should avoid decisions that would make that impossible later, but no multi-user UI or auth is built now.

## 5. Data Model

### 5.1 Category
- `id`
- `name`
- `type`: `INCOME` | `EXPENSE`
- `built_in` — true for exactly one row per type, "Other Expense" (`EXPENSE`) and "Other Income" (`INCOME`), the fallback for anything that fits nowhere else. Like the built-in institution (§5.10), identity is the flag, not the name — but unlike the institution, it can be **neither renamed nor deleted** (issue #117 unified this with the `fuel_category`/`dividend_category` flags below, which already blocked both). Set by the schema migration only; users can't create built-in rows.
- `fuel_category` / `dividend_category` — see §5.11 / §5.13. Independent of `built_in` and of each other; each caps at exactly one row, globally, and blocks both rename and delete the same way `built_in` does.
- `income_kind`: `ACTIVE` | `PASSIVE` | `OTHER` — set on every `INCOME` category, absent on `EXPENSE` ones. `ACTIVE` is earned by working, `PASSIVE` is received without it, `OTHER` is neither (gifts, refunds, selling belongings) so it inflates neither figure. Defaults to `ACTIVE`. The dividend category is `PASSIVE` and "Other Income" is `OTHER`; both are protected, so neither can change. Not versioned: changing it reclassifies every past transaction of the category, because it corrects a label rather than recording a change over time (unlike a budget cap, §5.6). The audit log (§5.12) keeps the change.
- Flat list — no subcategories.
- Fully editable (rename/add/remove) by the user, except the four protected rows above (`built_in` ×2, `fuel_category`, `dividend_category`), which are migration-seeded once and can be neither. No other starter data is migration-seeded ([ADR 0028](adr/0028-fixed-taxonomy-values-and-onboarding-seeded-categories.md)) — the regular starter categories a fresh install offers are presented and inserted during onboarding instead (§6.7), as ordinary, unprotected rows chosen in the user's own language.

### 5.2 Payment Method
- `id`
- `name`
- Flat list — no subcategories.
- Fixed system list, seeded once by migration: Debit Card, Credit Card, PIX, Cash. Never user-created, renamed or deleted ([ADR 0028](adr/0028-fixed-taxonomy-values-and-onboarding-seeded-categories.md)) — unlike Category (§5.1), this isn't personal data, so there's no onboarding step or customization for it.
- Orthogonal to Account (§5.4): a checking account can be moved via debit card or PIX; this field records which rail was used, the account records which pot of money it hit. Informational only — does not affect balance math.

### 5.3 Transaction
- `id`
- `date`
- `amount` (positive, sign implied by category type)
- `category_id`
- `type`: `INCOME` | `EXPENSE` (denormalized from category or derived)
- `account_id` — the account this transaction hits; drives that account's running balance (see §5.4)
- `payment_method_id` — informational only (see §5.2)
- `recurring_template_version_id` (nullable) — set when the transaction originated from a confirmed recurring occurrence
- `note` (optional free text)

An expense transaction on an asset account (checking/savings/cash) reduces that account's balance. An expense transaction on a credit card account **increases** the amount owed on that card.

### 5.4 Account
- `id`
- `name` (e.g. "Itaú Checking", "Nubank Credit Card")
- `institution_id` (required) — references an `Institution` (§5.10); "No institution" when the account isn't held at one
- `type`: `CHECKING` | `SAVINGS` | `CASH_WALLET` | `CREDIT_CARD` | `INVESTMENT`
- `opening_balance`: value as of `opening_balance_date`, set once when the account is created.
  - For `CHECKING` / `SAVINGS` / `CASH_WALLET`: an asset balance (money available).
  - For `CREDIT_CARD`: amount owed at the start (a liability).
  - For `INVESTMENT`: **must be empty** (null). An investment account's value comes only from its products' snapshots (§5.8), so an opening balance would be a field that never shows up in any balance — or, if it were added, would double-count the first snapshot.
- `opening_balance_date` (empty for `INVESTMENT`, same reason)
- `closed_date` (nullable) — set when the user closes the account.

An `INVESTMENT` account is a container for investment products (§5.8), e.g. "XP Investimentos" or "Previdência Privada". Transactions and recurring templates can't be posted to it — money enters and leaves it only through a trade confirmation (§5.5; a plain transfer can't target it), and its value is set by snapshots. An `INVESTMENT` account has no opening *balance*; a holding's starting quantity and cost basis are recorded as an opening position instead (§5.15), which moves no cash and adds nothing to the account's balance.

A closed account can no longer be selected for new transactions, transfers, or recurring templates — it drops out of the "create new" pickers and the live account balances widget (§6.8) — but all its historic rows are untouched, still counted correctly in past net worth (§5.9), and still included in data export (§6.9). Its balance is simply whatever it was as of `closed_date`; no further activity can touch it. Closing an account auto-deactivates (`active = false`) any `RecurringTemplate` (§5.7) still pointing at it, so no pending occurrence is ever generated into a closed account. An `INVESTMENT` account can only be closed once all its holdings are closed (§5.8).

An account is closed rather than deleted once it has any history, but one with none can be hard-deleted (ADR 0017): no transaction, transfer (either side), recurring template (active or not) or investment holding (open or closed) references it. It works for open and closed accounts alike; otherwise the request is rejected and the user closes the account instead. An account with only an opening balance counts as history-free, yet it counts in past net worth (§5.9) from its opening date, so deleting it changes past net worth; the UI warns about this. Deleting the last account returns the app to onboarding (§6.7).

Running balance for an account at any point in time = `opening_balance` + sum(income transactions on it) − sum(expense transactions on it) + sum(transfers in) − sum(transfers out), all up to that date. For a `CREDIT_CARD` account, this running value **is** the amount currently owed — expenses increase it, transfers in (payments) decrease it. For an `INVESTMENT` account the balance is different: it is the sum of its products' latest snapshots as of that date (§5.8). Transfers in or out of it (buys and sells) do not change it — only snapshots do.

### 5.5 Transfer
- `id`
- `date`
- `from_account_id`
- `to_account_id`
- `amount` — the cash that actually moved; for a trade confirmation (below) this is backend-derived, not user-entered
- `note` (optional)
- `taxes` (nullable) — a trade confirmation's single aggregate tax/fee figure, never apportioned per line
- zero-or-one `TradeConfirmation`, holding one-or-more `TradeConfirmationLine`s (below) — absent on a plain transfer

Represents money moving between two accounts you own — most commonly paying a credit card statement from a checking account. A transfer decreases the source account's balance and decreases the destination account's amount-owed (if a credit card) or increases its balance (if an asset account). Transfers are not categorized, do not count toward budgets, and do not change net worth (an asset going down and a liability going down by the same amount nets to zero) — they only move value between accounts.

**A plain (lineless) transfer can never touch an `INVESTMENT` account**, on either side. An `INVESTMENT` account has no cash balance of its own (§5.4/§5.8 - its value is only the sum of its holdings' latest snapshots), so a plain transfer into or out of one would move cash with no trackable destination and no way to later spend it through a trade confirmation (below, whose cash side must not itself be `INVESTMENT`). Money enters and leaves an `INVESTMENT` account only through a trade confirmation. The one other way a holding gets a quantity and a cost basis, an opening position (§5.15), moves no money: it has no cash account and no transfer.

**Buys and sells of investments are transfers carrying a trade confirmation**, not transactions: buying swaps cash for an investment and earns or spends nothing, so it must not count as an expense or income, hit a budget, or need a category or payment method (same reasoning as paying a card statement). A trade confirmation models a real *nota de negociação* — one cash settlement that can cover several products under one shared tax figure ([ADR 0024](adr/0024-trade-confirmations-as-multi-line-transfers.md)):
- One confirmation = one shared cash account + one shared `INVESTMENT` account + one-or-more `TradeConfirmationLine`s: `investment_product_id`, side `BUY`/`SELL`, `quantity`, `unit_price` (both mandatory, up to 8 decimals), optional resulting balance, optional close-holding flag (SELL only). Mixed BUY/SELL lines, including the same product on more than one line (partial fills, or a same-day round-trip), are allowed.
- Each line's `(product, the confirmation's INVESTMENT account)` must already resolve to an open `InvestmentHolding` (§5.8) — a holding is never created implicitly by a trade.
- The backend derives `amount` and direction from the lines and `taxes` (net BUY cost minus net SELL proceeds minus taxes; the sign picks `from_account_id`/`to_account_id`), rounded once after netting; a net of exactly zero is rejected. The client never sends `amount`/direction for a confirmation — only a plain (lineless) transfer has a user-entered `amount`/direction.
- The cash side changes immediately. The investment side changes only when a snapshot is recorded (§5.8), so net worth dips after a buy until the new snapshot is entered; any line may carry an optional resulting balance that records that line's holding's snapshot in the same step, and a SELL line's close-holding flag closes that holding.
- `quantity`/`unit_price` are record-only beyond deriving `amount` — nothing cost-basis- or gain/loss-related is computed from them (§3).

### 5.6 Budget (versioned)
- `Budget`
  - `id`
  - `category_id` (expense categories only)
- `BudgetVersion`
  - `id`
  - `budget_id`
  - `monthly_cap` (amount; `null` on a **tombstone** version, see below)
  - `effective_from` (the first month this cap applies to)
  - Editing the cap creates a **new version**, effective going forward only; it does not alter prior versions.
  - **Stopping** a budget ("delete" without losing history) stores a **tombstone version**: a `BudgetVersion` with a `null` `monthly_cap`, meaning "no budget from `effective_from` onward". Earlier months keep their cap; months from the tombstone on have no budget (no line in the budget-vs-actual report); a later cap edit is a normal new version and **resumes** the budget, leaving the months in between unbudgeted. The budget row itself is never removed, so the category keeps its single budget (creating a second one is still rejected) and cannot be deleted while it exists. Rejected alternative: a nullable `ended_from` on `Budget`, which cannot represent stop-then-resume (the gap months would fall back to the old cap).
- Considered remodeling `Budget`/`BudgetVersion` after `AllocationPlan`/`AllocationPlanVersion` (§5.13) — one singleton row + a version holding the full set of category caps, replaced wholesale on edit — instead of one `Budget` per category with its own independent cap timeline. Rejected: it would force replacing every category's entry whenever just one cap changes, collapse each category's independent stop/resume timeline into a single shared one, and need a nontrivial migration merging today's per-category histories into one union timeline. Kept per-category.
- Single period type for all categories: calendar month, resets monthly.
- "Actual" for a given month = sum of expense transactions in that category within the month, across all accounts.
- "Budget" for a given month = the `monthly_cap` of whichever `BudgetVersion` was effective during that month — so past months' budget-vs-actual stays accurate even after the cap is later changed.

### 5.7 Recurring Template (versioned)
- `RecurringTemplate`
  - `id`
  - `category_id`
  - `account_id` — the account the generated transaction will be posted to
  - `label` (e.g. "Rent")
  - `active` (boolean, default true) — when set to false, no further pending occurrences are generated; past transactions and version history are untouched. Reactivating (`active` back to true) resumes generation from the current version.
- `RecurringTemplateVersion`
  - `id`
  - `template_id`
  - `amount`
  - `day_of_month`
  - `effective_from` (date this version starts applying)
  - Editing a template's amount/day creates a **new version**; it does not alter prior versions.
- Generation is **lazy/catch-up**, not a real-time scheduler: on backend startup or next relevant request, for each active template, the system generates one pending occurrence for every cycle whose `day_of_month` has passed since the last occurrence was generated, each dated correctly for its own cycle. This matters because the app runs on-demand (§7.3) rather than staying always-on — if it's off for two months, coming back online produces two dated pending occurrences to confirm, not zero and not a merged one.
- The user **confirms** a pending occurrence, which creates a `Transaction` (on the template's account) linked to the specific `RecurringTemplateVersion` that generated it (`recurring_template_version_id`).
- Past transactions keep pointing to whatever version was active when they were created — editing the template later never rewrites history.
- A single past transaction can still be hand-edited directly (amount/date/account) without touching the version chain — this is a plain transaction edit, not a template edit.

### 5.8 Investment Category, Sub-category, Product, Holding & Snapshot (manual valuation)

Investments live in accounts of type `INVESTMENT` (§5.4) — there is no separate investment-account entity, so one account list, one institution link and one closing rule cover cash and investments alike. What is specific to investments is below; valuation stays manual (snapshots), and buys/sells are transfers (§5.5).

- `InvestmentCategory`: `id`, `name` — the top level of a two-level, fixed system taxonomy, seeded once by migration and never user-created, renamed or deleted ([ADR 0028](adr/0028-fixed-taxonomy-values-and-onboarding-seeded-categories.md)): Fixed Income, Variable Income, Funds, Pension (Previdência), International, Crypto, Other.
- `InvestmentSubcategory`: `id`, `investment_category_id` (fixed by the seed), `name` — the instrument class within a category, same fixed/migration-only treatment as `InvestmentCategory`. Names are unique **per category**, not globally ("ETFs" and "Stocks" exist under both Variable Income and International). Seeded defaults:
  - Fixed Income: Tesouro Selic, Tesouro IPCA+, Tesouro Prefixado, CDB, LCI, LCA, CRI, CRA, Debentures, Savings (Poupança), RDB, Tesouro RendA+, Tesouro Educa+
  - Variable Income: Stocks (Ações), REITs (FIIs), ETFs, BDRs
  - Funds: Fixed Income Funds, Multimercado, Equity Funds, Renda Fixa DI, Crédito Privado, FIDC, FIP, Cambial
  - Pension (Previdência): PGBL, VGBL
  - International: Stocks, ETFs, Bonds, REITs, Funds
  - Crypto: Bitcoin, Stablecoins, Altcoins
  - Other: Gold (Ouro)
  - Fiagro funds are not a sub-category of their own: they sit under "REITs (FIIs)" (Fiagro is an FII segment, §5.13), which the FII page and the allocation plan select by name.
- `InvestmentProduct`: `id`, `investment_category_id` (required), `investment_subcategory_id` (optional, and must belong to the chosen category — some categories, like Crypto, have no natural sub-level), `name` (the specific instrument, e.g. "PETR4", "BOVA11", "Tesouro Selic 2029"; unique across all products — one product represents that instrument everywhere it's held), `additional_notes` (optional) — pure taxonomy plus a free-text remark about the instrument itself; no account and no closed date (ADR 0020).
- `InvestmentHolding`: `id`, `product_id`, `account_id` (an `INVESTMENT` account, open), `closed_date` (nullable), `additional_notes` (optional) — the product as actually held in one account, unique per `(product_id, account_id)`. The same instrument held at two brokers ("Tesouro Selic 2029" at both XP and Nubank) is one `InvestmentProduct` with two holdings, not two products (ADR 0020). A holding is created explicitly ("add this product to this account"), never implicitly by recording a trade. A holding has at most one opening position (§5.15).
- `InvestmentSnapshot`: `id`, `holding_id`, `date`, `balance` (zero or more — `0` is a legitimate value for a liquidated position) — manual value entry per holding, added whenever the user wants to update it, no scheduled cadence. One snapshot per holding per date: entering another for the same date replaces it, which keeps "latest snapshot" unambiguous. A snapshot can also be edited (its date and balance) or deleted afterwards; moving it onto a date that already has one is refused, and so is any edit or delete that would leave a closed holding's latest snapshot non-zero.
- Latest snapshot per holding = current value of that holding. A product's total value (used in the category/sub-category allocation views) is the sum of its holdings' latest snapshots; an `INVESTMENT` account's balance is the sum of the latest snapshots of the holdings pointing at it (both rollups computed on read, not stored).
- **Keeping snapshots fresh.** Because a buy or sell (§5.5) changes cash immediately but a holding's value only when a snapshot is recorded, a holding whose latest transfer is dated after its latest snapshot (or that has a trade but no snapshot) is flagged as needing a snapshot, in the product list and on the allocation view. A trade can carry an optional resulting balance, which records that snapshot in the same step ("Sold entire position" records `0`). A holding can only be closed while its latest snapshot is `0` or absent, so a closed holding never keeps counting a stale value. An opening position (§5.15) counts like a trade for this rule: a holding is also flagged when its opening position is dated after its latest snapshot, or it has one and no snapshot at all.
- Reclassifying a product changes how past dates group it in allocation views, since grouping uses its current category and sub-category.
- **Delete safety** — `INVESTMENT` accounts follow the `Account` rule (§5.4): closed once they have history, hard-deleted only while nothing references them. A holding with any snapshot or buy/sell transfer can't be hard-deleted either (it would orphan that history and break past net worth/allocation calculations) — it can only be closed (`closed_date` set), which drops it from "add a trade" pickers and live views while its history stays intact and exportable. Hard delete is only allowed for a holding with zero history. A product can only be hard-deleted while it has zero holdings at all and no goal allocation (§5.16). Category and sub-category are both fixed system taxonomy now (above) — neither is ever deletable, so there is no in-use guard to speak of for them. A holding with an opening position (§5.15) can't be hard-deleted either; deleting the position itself leaves any snapshots in place.

### 5.9 Net Worth (computed, not stored)
`net_worth(as_of_date)` = Σ asset account balances (`CHECKING`/`SAVINGS`/`CASH_WALLET`, as_of_date) + Σ investment account balances (`INVESTMENT`, as_of_date; each the sum of the latest snapshots of the holdings it contains) − Σ credit card account balances (as_of_date)

An account counts at a given date only if it existed and wasn't yet closed then: opened on or before that date and either never closed or closed after it. This is what keeps past months unchanged when an account is closed later. An `INVESTMENT` account has no opening date; it simply contributes `0` until its first snapshot.

A time series for the net worth trend chart is computed either by evaluating this formula at each date where any underlying value changed (transaction, transfer, or investment snapshot), or at each month-end (the current month at today), carrying values forward through months with no activity. Both variants report the asset, liability and investment parts separately, so gross and net totals can both be charted.

### 5.10 Institution
- `id`
- `name` (e.g. "Nubank", "Itaú", "XP") — unique, flat and user-editable, same pattern as categories (§5.1). No type, no `closed_date`: it is a label, not something with a lifecycle.
- `built_in` — true for exactly one seeded row, "No institution", which stands in for money that isn't at any institution (cash wallet, a private pension). It is the default when picking an institution and can be **neither renamed nor deleted** ([ADR 0028](adr/0028-fixed-taxonomy-values-and-onboarding-seeded-categories.md) — the same rule as Category's `built_in`, §5.1). Set by the schema migration only; users can't create built-in rows.

An `Account` (§5.4, of any type including `INVESTMENT`) points at exactly one institution, so the same institution can group a checking account, a credit card and a brokerage account, and every account always has a value to group by. Institution itself otherwise stays fully user-editable — only the one built-in row is protected. An institution that any account (open or closed) references can't be deleted — only renamed; re-pointing those accounts to another institution frees it. This is what makes "how much do I have at Nubank" answerable as a single grouping over §5.4 (see §9).

### 5.11 Vehicle & Fuel Details

**Vehicle**
- `id`
- `name` (e.g. "Civic", "Wife's Corolla") — unique, flat and user-editable, same pattern as categories (§5.1). A vehicle referenced by any fuel transaction (below) can't be deleted — only renamed.

**Fuel category**
- Exactly one `Category` (§5.1) carries `fuel_category` (true), a flag independent of `built_in`: a `Transaction`'s fuel details (below) may be present only when its category is this one, and must be present when it is. Like `built_in`, it can't be created by the user and is set once by the schema migration — but unlike `built_in`, this category can't be renamed either, since the flag's identity has to stay structurally trustworthy for the invariant it enforces ([ADR 0021](adr/0021-fuel-details-on-transaction.md)).

**Fuel details** (optional, on `Transaction`, §5.3)
- `vehicle_id`
- `fuel_type`: `ETANOL` | `ETANOL_ADITIVADO` | `GASOLINA` | `GASOLINA_ADITIVADA` — fixed list, not user-editable (§3)
- `liters`
- `price_per_liter`
- `km_since_last_fill` (optional — absent for a vehicle's first recorded fill, since there's nothing to diff against)
- `odometer` (optional, purely informational — never used to derive `km_since_last_fill` or any ratio)

`amount` (§5.3) stays the cash that actually moved; it is not cross-validated against `liters × price_per_liter`, since receipts round each to different precision. Derived, computed on read and never stored: km per liter = `km_since_last_fill / liters`; amount per km = `amount / km_since_last_fill`; liters per km = `liters / km_since_last_fill`. All three are `null` when `km_since_last_fill` is absent.

### 5.12 Audit Log Entry
An append-only record of one committed change (ADR 0022). Not part of net worth or any report.
- `id`
- `occurred_at` (timestamp, from the application clock)
- `entity_type`, `entity_id` (no foreign key — a deleted entity's entries remain) and `entity_label` (a snapshot of the entity's name or description at the time, so a deleted entity is still readable)
- `action`: `CREATE`, `UPDATE`, `DELETE`, `CLOSE`, `REOPEN`, `STOPPED` (a budget stopped from a month on) or `GENERATED` (recurring catch-up summary)
- `origin`: `USER` or `SYSTEM` (lazy recurring generation and cascades such as closing an account deactivating its templates). There is no actor: the app's one shared login (§6.15) is a lock on the door, not an identity to attribute changes to (§3).
- `changes`: field → `{from, to}` diff
- `request_id`: ties together the entries one click produced

Versioned entities (§5.6, §5.7) log as an `UPDATE` on the logical entity, diffed between the previous and the new version. An update that changes nothing is not logged. Entries are written in the same transaction as the change, are never edited or deleted, and are not part of any report (§6.9).

### 5.13 Investment Segment, Allocation Plan & FII Dividends

**InvestmentSegment**
- `id`
- `name` — flat, fixed system taxonomy, same treatment as `InvestmentCategory`/`InvestmentSubcategory` (§5.8): seeded once by migration, never user-created, renamed or deleted ([ADR 0028](adr/0028-fixed-taxonomy-values-and-onboarding-seeded-categories.md)). Orthogonal to the category/sub-category taxonomy: a sub-category like "REITs (FIIs)" is an asset class, a segment is what kind of real estate it holds. Seeded with common B3 FII sectors, compared across Fundamentus, Investidor10, Status Invest and ANBIMA: Lajes Corporativas, Shoppings, Logística, Papel (Recebíveis), Híbrido, Fiagro, Hospitalar, Residencial, Fundo de Fundos, Hotel, Agências Bancárias, Educacional, Desenvolvimento, Outros.

**InvestmentProduct gains** (§5.8) — generalized beyond FIIs, so a future ticker-based asset (stocks, ETFs) reuses the same fields without a migration, even though the FII page (§6.13) is the only UI that manages them for v1:
- `ticker` (optional, e.g. "KNRI11") — distinct from `name`, which stays the descriptive label (e.g. "Kinea Renda Imobiliária").
- `segment_id` (optional, references `InvestmentSegment`).

**AllocationPlan / AllocationPlanVersion** — a single, versioned target allocation across FIIs, same versioning pattern as `Budget`/`BudgetVersion` (§5.6):
- `AllocationPlan`: `id` — one implicit singleton for v1, not per-category.
- `AllocationPlanVersion`: `id`, `plan_id`, `effective_from` (`YearMonth`, like `BudgetVersion`). Editing the plan creates a new version effective from a month; it never mutates an earlier version — same forward-only history, and the same same-month-correction carve-out `BudgetVersion` has.
- `AllocationPlanEntry`: `version_id`, `investment_product_id` (must be classified under the "REITs (FIIs)" sub-category), `target_percentage`. All entries of one version must sum to exactly 100%.
- The plan version effective for a given month is resolved the same way as a budget's current cap (§5.6): the version with the latest `effective_from` that is `<=` that month.

**Dividend category**
- Exactly one `Category` (§5.1) carries `dividend_category` (true), a flag independent of `built_in` and of `fuel_category` (§5.11): a `Transaction`'s `investment_holding_id` (below) may be present only when its category is this one, and must be present when it is. Like the fuel category, it's seeded once by the schema migration and can't be created, deleted or renamed by the user. A recurring template (§5.7) can't use it, since it has nowhere to name the holding.

**Dividend transaction link** (optional, on `Transaction`, §5.3)
- `investment_holding_id` — which holding paid the dividend. Present if and only if the transaction's category is the dividend category.

**Computed, not stored** (same sums-of-recorded-data style §5.8 already uses for `needsSnapshot` and the monthly value series — see §3):
- Cotas currently held, per product = sum of the `quantity` of every buy/sell transfer tagged with that product's holdings (buys positive, sells negative) — the running equivalent of §5.8's monthly `units`. An opening position (§5.15) adds its `quantity` the same way a buy does.
- Amount contributed, per product = sum of the `amount` of every buy transfer minus every sell transfer tagged with that product's holdings (net, not gross) — the running equivalent of §5.8's monthly `contributed`. An opening position adds its `quantity × unit_price` the same way a buy does.
- Actual allocation percentage, per product or per segment = that grouping's total value (§5.8's "sum of latest snapshots") divided by the total value of all FII products, restricted to the "REITs (FIIs)" sub-category; by segment, a product with no `segment_id` groups under "No segment".
- Planned allocation percentage, per segment = the current `AllocationPlanVersion`'s entries' `target_percentage` summed by each entry's product's `segment_id` (same "No segment" grouping).

### 5.14 Investment Split

_Specified, not built (F028/F029); planned for a release after 0.1.0._

**InvestmentSplit** (corporate action: desdobramento/grupamento de cotas — a stock/FII split or reverse split)
- `id`
- `investment_product_id` (references `InvestmentProduct`, §5.8) — a split is an event on the security itself, so it's recorded once per product and applies to every holding/account that holds it.
- `effective_date` — today or earlier; not scheduled ahead of time, consistent with how the rest of the app records events after the fact rather than looking them up from a market-data source.
- `before_units` / `after_units` (positive integers, e.g. `1`/`10` for a 1:10 split, `10`/`1` for a 1:10 reverse split/grouping) — the ratio as the broker/exchange states it, not a pre-reduced decimal factor.
- `additional_notes` (optional, bounded free text, same convention as every other entity's optional notes field).
- Append-only: a product can have more than one split over its lifetime (separate corporate actions, possibly years apart). No edit — a mistaken entry is deleted and re-entered instead.
- Out of scope for v1: cash-in-lieu for a fractional remainder ("sobra de desdobramento" — when a ratio doesn't divide a holding's quantity evenly and the broker sells the leftover fraction for cash) — if that happens, the payout is recorded as an ordinary transfer, not by this feature (§9).

**Computed, not stored** (same sums-of-recorded-data style §5.8/§5.13 already use — see §3): cotas currently held (§5.13) and the monthly `units` value-series field (§5.8) both multiply each historical buy/sell transfer's recorded `quantity` by the product of every `InvestmentSplit`'s ratio (`after_units / before_units`) for that product whose `effective_date` falls after the transfer's date and on/before the point being computed (today for the running total, the series point's own month-end for each monthly point). A trade's own recorded `quantity`/`unit_price` is never rewritten — only the derived total changes, and it changes exactly at the split's effective month, which is a real jump in units held, not a smoothing artifact (the position's value is unaffected). An opening position's quantity (§5.15) is multiplied the same way, with its `as_of_date` playing the role of the trade's date.

### 5.15 Investment Opening Position

See [ADR 0033](adr/0033-opening-position-as-cashless-holding-start.md).

**InvestmentOpeningPosition** (a holding's starting quantity and cost basis, recorded without moving cash)
- `id`
- `holding_id` (references `InvestmentHolding`, §5.8) — unique: at most one opening position per holding, on any holding of any product.
- `as_of_date` — today or earlier, no lower bound. The date the position is "as of", not necessarily when it was bought.
- `quantity` (positive, up to 8 decimals) and `unit_price` (positive, up to 8 decimals) — the same scale as a trade line (§5.5); `unit_price` is the broker's average price ("preço médio"). Amount contributed = `quantity × unit_price`, the same record-only arithmetic as a buy line (§3).
- No cash account, no transfer and no `taxes`: nothing moves in any cash account, and net worth is unaffected (the investment side still comes only from snapshots, §5.8).
- **Current value is not stored on the position.** It is an optional input at write time that records the holding's snapshot dated `as_of_date` (§5.8) in the same step, replacing a same-day snapshot the way a trade's resulting balance does. Skipping it leaves the holding flagged as needing a snapshot.

**Rules**
- It counts like a `BUY` line dated `as_of_date` in everything derived from trade lines: cotas held and amount contributed (§5.13), the monthly `units` and `contributed` series (§5.8; its cost lands in its as-of month, so the months sum to the running total), the needs-snapshot flag (§5.8) and the split adjustment (§5.14).
- **Date order**: a trade, or a trade edit, dated before its holding's opening position is rejected (`409`); creating or moving a position to a date after the holding's earliest trade is rejected (`409`). Same day is allowed. The position is the start of the holding's tracked history, so earlier trades would double-count.
- It can be edited and hard-deleted while the holding is open, audited (§5.12); deleting it leaves snapshots alone. It counts as holding history (§5.8 delete safety).

### 5.16 Goal & Goal Allocation

See [ADR 0034](adr/0034-goals-as-allocation-and-deterministic-projection.md).

**Goal** (something to save toward; allocation of products to it is part of the same concept)
- `id`
- `name` (required, bounded), `notes` (optional, bounded)
- `target_amount` (money, positive) and optional `target_date`. A goal without a date (an emergency fund) is projected until the target is reached.
- `planned_monthly_contribution` (money, zero or more): what the user intends to add each month. Constant, in today's money.
- `return_pessimistic`, `return_base`, `return_optimistic`: **real** annual returns in percent (above inflation, so "IPCA + 6%" is `6`), from `-50` to `100`, ordered pessimistic ≤ base ≤ optimistic. Everything about a goal is expressed in **today's money**; there is no inflation input.
- `status`: `ACTIVE`, `ACHIEVED` or `ARCHIVED`, set manually. An automatic "target reached" indicator shows when the allocated value is at least the target; it does not change the status.
- `show_on_dashboard` (default true). Archiving a goal turns it off, and turning it on for an archived goal is rejected; restoring a goal does not turn it back on.
- Edited in place and audited (§5.12); not versioned. Goals can be hard-deleted (their allocations go with them).

**GoalAllocation** (a share of an investment product assigned to a goal)
- `id`, `goal_id`, `product_id` (references `InvestmentProduct`, §5.8), `percentage` (above 0, up to 100, two decimals). Unique per (goal, product).
- The link is at **product** level and only investment products can be linked: a goal's value is `Σ percentage ÷ 100 × the product's value`, where a product's value is the sum of its holdings' latest snapshots (§5.8). A product with no snapshot counts as zero.
- For each product, the percentages across all **non-archived** goals sum to at most 100; the remainder is "unassigned". Archiving a goal frees its percentages; restoring it must fit again.
- A product with any goal allocation can't be hard-deleted (§5.8). Closing it is allowed and its value then reads as zero.

**Projection** (computed on read, never stored)
- Per scenario, month by month: `value[m] = value[m−1] × (1 + i) + contribution`, with `i = (1 + return)^(1/12) − 1` and contributions at month end, starting from the allocated value now.
- A dated goal gets: the projected value at the target date, the surplus or shortfall against the target, and the **monthly contribution required** to reach the target on time (zero if the allocated value alone is enough). A dateless goal gets the months until the target is reached, simulated up to 50 years ("not reached within 50 years" otherwise).
- It uses no market data and nothing is derived from prices (§3); it is an estimate that is only as good as the assumptions and the freshness of the snapshots.
- **Progress history** applies the **current** split to each product's monthly value series (§5.8). Past splits are not stored, so the chart is labeled "as of the current allocation".
- **Current pace** (computed on read, [ADR 0035](adr/0035-goal-estimates-from-history.md)): a fourth line, labeled "based on history", that rises from the goal's value now by the **average monthly increase of the goal's value over the last 12 months of history**: `(value now − value at the start of the window) ÷ months between`, a straight line. It mixes contributions and market moves (history cannot separate them), so it is a pace, not a return. The window starts at the first month with a value and **after the latest opening position** (§5.15) among the allocated products' holdings, so recording an existing holding is not read as growth; with fewer than 4 monthly points left there is no pace. For a dated goal it gives the value at the target date and the surplus or shortfall; for a dateless goal, the months until the target is reached (none if the pace is zero or negative, or beyond 50 years). It is in recorded (nominal) money, not today's money, and is labeled so.
- **Contribution suggestion** (computed on read): for each allocated product, its monthly `contributed` (§5.8) minus opening-position costs, times the goal's percentage, summed, averaged over the last 12 full months from the first month with a contribution, and never below 0. It only suggests a value for the planned monthly contribution and stores nothing. Both use the **current** split for the past.


## 6. Functional Requirements

### 6.1 Transactions
- Create/edit/delete a transaction: date, amount, category, account, payment method, optional note.
- List/filter transactions by date range, category, account, and payment method. The list lives in the unified Ledger (§6.16), which interleaves them with transfers and adds month navigation, a summary and text search.
- View running balance per account.
- The description field suggests earlier transaction descriptions (from the first character typed, ignoring case and accents). Picking one also fills category, account, payment method and, for fuel, vehicle and fuel type from the latest match, never the amount and never a field the user chose. Holding-linked dividends are not suggested, nor descriptions unused among the 1,000 most recently used.

### 6.2 Accounts & Transfers
- CRUD on accounts (name, institution picked from §6.10 — defaults to "No institution", type, opening balance, opening balance date). For an `INVESTMENT` account the opening balance and date are not asked for (§5.4). A new account's type is picked first, from five tiles (checking, savings, cash, credit card, investment); an existing account's type cannot be changed.
- View an account's running balance and its transaction/transfer history: one month-scoped Ledger section on the account page, read-only (§6.16), whose month is kept in the URL.
- The account page shows the account's name, institution, type and status, with edit, close and delete in its menu (deleting returns to the Accounts page). Tiles show the balance (labelled "Owed" on a credit card; "Invested", with the number of open holdings, on an `INVESTMENT` account), the opening balance with its date (not on an `INVESTMENT` account) and, once closed, the closing date. An `INVESTMENT` account also lists its products with each holding's latest snapshot value and date, marked when it needs a snapshot (§5.8); its month section shows the trades without an income and expense summary.
- Create a transfer between two accounts (date, from, to, amount, optional note); view transfer history. A trade on an `INVESTMENT` account is instead entered as a trade confirmation: a shared cash account and `INVESTMENT` account, one or more product lines (quantity, unit price, optional resulting balance), and one shared taxes figure — the backend derives the settlement amount and direction (§5.5, §6.6).
- A plain transfer's description field suggests earlier plain-transfer descriptions the same way (§6.1), filling the From and To accounts. Trade confirmations are neither suggested nor offered suggestions.
- Close an account (sets `closed_date`; auto-deactivates any recurring templates pointing at it). Closed accounts are excluded from "create new" pickers and the live balances widget, but remain browsable/exportable with their full history. An `INVESTMENT` account can only be closed once all its holdings are closed.
- Delete an account that has no history at all (§5.4, ADR 0017), open or closed; an account with any transaction, transfer, recurring template or investment holding can only be closed. The confirmation warns that deleting an account with an opening balance changes past net worth.
- The Accounts page shows accounts as cards in three **account groups**: Cash and bank (checking, savings, cash wallet), Credit cards and Investment accounts, each with its total (a credit card group's total is the amount owed). A strip above them shows the three group totals and net worth (§5.9). With "Show closed", closed accounts form a fourth, muted Closed group. Edit, close and delete sit in each card's menu; the card opens the account page.

### 6.3 Categories & Payment Methods
- CRUD on categories (name, type, and the income kind of an income category, §5.1), except the four protected rows (§5.1), which can be neither edited nor deleted. ~~Deleting a category with existing transactions should be blocked or require reassignment (implementation detail, decide at build time — flagged here as an edge case to resolve, not a new open decision for this PRD stage).~~ Decided in F002's spec: blocked with `409` when referenced by a transaction, budget or recurring template; the UI surfaces it as "reassign them first" rather than a generic error.
- Payment methods are a fixed, read-only system list (§5.2) — no create, rename or delete. Displayed read-only on the Settings page's System values tab (§6.18).

### 6.4 Budgets
- Set a monthly cap per expense category.
- Edit a cap → creates a new version, effective going forward; prior months keep showing the cap that was actually in effect then.
- Stop budgeting a category from the current month (a tombstone version, §5.6): prior months keep their cap and the category leaves the report from that month on. Resume it later by setting a cap again.
- View budget-vs-actual for the current month (and prior months, using each month's effective cap) per category, across all accounts.
- Visual indicator when actual exceeds cap (in-app only — no notifications/email, consistent with no-auth/local-only scope).
- A month overview above the list: total spent of total budgeted and the amount left, over the budgeted categories only. An "Over budget" label marks each category whose actual exceeds its cap. No spending-pace or per-day figures.

### 6.5 Recurring Templates
- Create a recurring template (category, account, label, amount, day-of-month).
- The label field suggests transaction descriptions the same way (§6.1), filling category and account.
- Edit a template → creates a new version, effective going forward only.
- Stop a template: toggle `active` to false — no new pending occurrences; existing history preserved. Reactivate by toggling back to true.
- View/confirm pending occurrences (surfaced on the dashboard as "Waiting to confirm").
- Confirming an occurrence creates a linked transaction; user may adjust the amount/date/account at confirmation time without creating a new template version (one-off variance on an otherwise-recurring bill).
- The Ledger's Recurring section (§6.16) is a second place to confirm or dismiss a pending occurrence, for the month it is due in.
- The Recurring page lists pending occurrences first (Confirm / Dismiss), then a strip of the current month's days marking the due day of each active template (income and bills told apart by a symbol as well as colour, today outlined), then the templates.

### 6.6 Investments
- Investment categories and, under each, sub-categories (name) are a fixed, read-only system taxonomy (§5.8) — no create, rename or delete; displayed read-only on the Settings page's System values tab (§6.18).
- Investment accounts are ordinary accounts of type `INVESTMENT` (§6.2). Create an investment product (name, category, optional sub-category, optional notes) together with its first holding (an `INVESTMENT` account) and, optionally, that holding's opening position (§5.15); add further holdings for the same product in other accounts later. Edit a product's taxonomy/notes at any time. Close a holding instead of deleting it once it has any snapshot or buy/sell history — delete is only offered while it still has zero history; a holding can only be closed while its latest snapshot is `0` or absent. A product itself can only be hard-deleted while it has zero holdings.
- Buy or sell products held in a given account via a trade confirmation (§5.5): the transfer form's trade mode (§6.2), picking the cash account and the `INVESTMENT` account, then one or more lines (product, side, quantity, unit price, optional resulting balance, optional "Sold entire position" close-holding flag on a sell line) and one shared taxes figure; the backend computes and enforces the settlement amount/direction. Each line's product must already have a holding in that account. Record-keeping only — quantity and price never affect computed value beyond deriving the settlement amount.
- Add a balance snapshot (date + balance) to any holding; a second one for the same date replaces the first. Edit a snapshot's date and balance or delete it from the holding's snapshot history (refused when it would clash with another snapshot's date, or leave a closed holding with a non-zero latest snapshot).
- Record snapshots for every open holding in one go from a snapshot sheet (a "Record snapshots" button on the Investments page): one date for the whole sheet, one row per open holding with its previous balance and date, grouped by account with the holdings that need a snapshot (§5.8) first and marked, a blank balance input per row (a blank row is skipped) and the live difference from the previous balance; Enter moves down the rows and, from the last, to Save. A balance that is negative or has more than two decimals is flagged on its row before anything is sent and holds Save back. Saving is atomic: all filled rows are recorded in one transaction (a same-day snapshot is replaced, as for a single one), or none is, and one message says how many were saved; a rejected sheet (a holding deleted in the meantime, or a concurrent write to the same holding and date) keeps everything typed, highlights the offending rows with the reason and offers a retry. Each snapshot is logged as its own Activity entry (§6.12). Closed holdings are not on the sheet. A bar fixed to the bottom of the sheet counts the filled rows and holds Save.
- The Investments page keeps its selected tab (Accounts or Products) in the URL, so a reload or link restores it.
- The Investments page shows the total invested value and a value-over-time chart for all products together: month-end value and net contributions summed over every product, the last 6 months by default. No gain or return figure is derived from the two lines (§3).
- View snapshot and buy/sell history per holding, plus a monthly value series per product (month-end value summed across its holdings from their latest snapshots, net contributions from buys minus sells and their running total, units held when quantities were recorded).
- The product page shows the product's category chips, the goals it is allocated to (§6.17) and its menu (edit, delete; deleting returns to the Investments page); tiles for current value (summed over its holdings), contributed to date and units held; and tabs kept in the URL: Overview (value and contributed to date over time, with the monthly table on request), Holdings (one card per holding with Buy, Sell, its menu and its opening position), Snapshots (one holding at a time) and Trades. No gain or return figure (§3).
- List all investment products across accounts, filterable by category, sub-category, account (has a holding there) and status (open/closed, derived from whether any of its holdings is still open), searchable by name. Each lists the latest snapshot (value and date) of every open holding, one line per account, never summed per product.
- View investment allocation: latest snapshot per holding, grouped and summed by category, by sub-category, or by account (pie chart; the category view drills into its sub-categories; products without a sub-category form a "No sub-category" slice). Holdings flagged as needing a snapshot (§5.8) are marked, rolled up to their product and account.
- Record a split or reverse split (desdobramento/grupamento) on a product: ratio (e.g. "1 : 10") and effective date, deletable; view a product's split history (§5.14). Changes only the derived cotas-held/units totals — past buy/sell records keep their originally recorded quantity and price unchanged.
- Record an opening position for a holding (as-of date, quantity, average unit price, optional current value) without moving cash (§5.15): from the optional "Opening position" section of the create-product form (one step: ticker, segment, cotas, average price, current value), or from the product detail page's opening-position card, which also edits and deletes it. A trade dated before a holding's opening position is rejected.

### 6.7 Onboarding
- First-run, two-step flow while no account exists yet. Step 1: create at least one account, picking its type from tiles first, then setting its name, its institution (which defaults to "No institution"; a new one can be created inline) and, except for an `INVESTMENT` account, its opening balance and opening balance date. Step 2: a list of suggested starter categories (§5.1), presented and, if accepted, inserted in the current UI language (§6.14) — every suggestion pre-selected, the user can uncheck any and add their own custom categories by name and type. Finishing is always allowed regardless of how many (including zero) are selected; a note reminds the user categories can be added, renamed or removed anytime later from Settings. Accepted/custom categories are inserted as ordinary categories, indistinguishable from anything added later.

### 6.8 Dashboard
- Monthly spend by category (current month, chart or table).
- Budget-vs-actual bars, one per budgeted category.
- Account balances overview (list of accounts with current running balance).
- Net worth trend over time (line chart), switchable between change-date points and monthly points.
- Investment allocation by category, drilling into sub-categories (pie/bar chart, from latest product snapshots).
- Upcoming recurring bills (pending occurrences awaiting confirmation).
- Key figures, in a row of tiles above everything else: net worth with its change since the end of the previous month (an amount, plus a percentage of the absolute previous value; no percentage when there is no previous value or it was 0); the current month's income, expense and net (transfers excluded, as in the Ledger summary, §6.16); and the number of pending occurrences waiting to be confirmed, linking to the Recurring page.
- Layout: the key-figure tiles; then the net worth chart beside the account balances; then spend by category, budget vs actual and investment allocation; then the active and passive income card (only while there is income); then the goals card (only while a goal is flagged, §6.17) and the occurrences waiting to confirm, each across the full width. The widgets stack in the same order on narrower screens; on a phone the net worth tile comes first and income and expense sit side by side, with the month's net under them.
- Active and passive income: a full-width card above the goals card, hidden while the charted months hold no income.
  - **Passive income coverage**: passive income ÷ all expenses (transfers excluded) over the last 12 full months, starting no earlier than the month of the first transaction. Shown with the average passive income and average expense per month. No value, with the reason, when there is no full month yet or no expense in the window; it may exceed 100%.
  - **Monthly bars**: the last 12 months including the current one (marked as partial), each stacked by income kind (§5.1).
  - Only income logged as a transaction counts: interest accruing inside an investment's snapshot value is not income (§3).
- Goals (§6.17): the goals the user flagged "show on dashboard", each with a progress ring and one status line; hidden when none is flagged.

### 6.9 Reports
Eleven curated, human-readable reports a user generates on demand, superseding the earlier all-entity backup-shaped export (F013) now that real database backups (§7.3-adjacent, F018) are the disaster-recovery mechanism — these reports are for reading and analysis, not recovery (see Non-Goals, §3).
- **Transactions & Transfers**: one combined chronological statement, date range + account + category filters.
- **Account balances**: every account's balance as of a selectable date (falling back to the latest value at or before it).
- **FII portfolio**: the FII portfolio list (§6.13) as of a selectable month.
- **Fuel history & stats**: every fill-up in a date range with its per-row ratios (§5.11), plus a per-vehicle summary (total spent, total liters, average km/L).
- **Budgets & spending by category**: every category with spend in a selected month — cap/actual/variance where a budget exists (§6.4), actual only otherwise. One month at a time.
- **Investments**: every holding's latest snapshot as of a selectable date, plus its trade/transfer activity within a date range and a separate section listing each holding's opening position (§5.15).
- **Net worth trend**: the existing trend series (§5.9) over a date range, with the same monthly/every-change choice.
- **Recurring templates / fixed costs summary**: every currently active template as of a selectable date.
- **Investment allocation**: by institution (every holding, any product) and by FII segment (§5.13), as of a selectable date/month.
- **Dividend income**: dividend transactions (§5.13) in a date range, per-product totals with a per-month subtotal.
- **Annual summary**: one calendar year's total income, total expense, and net worth at year-start/year-end with the delta.
- One or more report types are selected per generation, through one shared set of filters (date range, as-of date, account, category, vehicle, month); a report ignores a filter dimension it has no use for. One type generates its own file (CSV, or both a CSV and a PDF for the two reports where a printable layout helps); more than one type, or a single type that itself produces more than one file (the CSV+PDF pair), bundles into a single ZIP.
- Reports are picked as selectable cards; only the filters the selected reports use are shown, and a bar that stays in view says how many are selected and what will download (one file or a ZIP).
- Not part of any report: the audit log (§5.12).

### 6.10 Institutions
- CRUD on institutions (name), from a settings screen next to categories and payment methods.
- An account (of any type, including `INVESTMENT`) always has an institution: it picks one from that list (defaulting to the seeded "No institution" row) and can change it; typing a new name in the picker creates the institution inline.
- "No institution" can be neither renamed nor deleted. Deleting any other institution referenced by an account (open or closed) is blocked; renaming is always allowed. Deleting asks for confirmation first.

### 6.11 Fuel Tracking
- CRUD on vehicles (name), from a settings screen next to categories, payment methods and institutions. A vehicle referenced by any fuel transaction can't be deleted; renaming is always allowed.
- Recording a fuel purchase is an ordinary transaction (§6.1) with the fuel category (§5.11) selected: the form then also asks for vehicle, fuel type, liters, price per liter, an optional km since the last fill and an optional odometer reading. Changing the category away from the fuel category on an existing fuel transaction is rejected until its fuel details are cleared.
- Per-vehicle fuel history: a filtered transaction list for a selected vehicle, plus three time-series charts scoped to that vehicle — price per liter (one line per fuel type), km per liter, and amount spent per km — plotted per fill, with no date aggregation.
- Above the charts, per selected vehicle: average km per liter over its last 3 fills that have km data, spend per km over the last 90 days, the last fill's price per liter (with fuel type and date), and the amount spent and number of fill-ups this calendar year. The three charts are tabs of one card.

### 6.12 Activity Log
- A read-only Activity page lists every logged change, newest first, grouped by day in the viewer's local time zone, filterable by date range, entity type, action and origin. Each entry expands to its field-by-field before/after diff.
- Logged: every committed create, update, delete, close, reopen and stop on every entity; recurring catch-up as one summary entry per template per run (`SYSTEM`); side effects of a change as their own `SYSTEM` entries. Not logged: reads, navigation, rejected requests, updates that change nothing.
- A batch action (the snapshot sheet, §6.6) logs one entry per recorded snapshot, all sharing one request id; the page does not group them in v1 (§9). A snapshot's entry is labelled "Product (Account)", so an update (whose diff shows only the balance) still says which holding it belongs to.
- The log starts when the feature is deployed; earlier history is not reconstructed. The log cannot be edited or cleared from the app, and there is no undo from it.

### 6.13 FII Portfolio
- A dedicated page, scoped to investment products classified under the "REITs (FIIs)" sub-category (§5.8).
- List every held FII: one row per product, aggregated across every account holding it (closed holdings hidden by default, with a filter to reveal them) — ticker, name, segment, cotas currently held, amount contributed, current value, latest snapshot date (§5.13).
- Investment segments are a fixed, read-only system taxonomy (§5.13), displayed read-only on the Settings page's System values tab alongside investment categories (§6.6); assign one to a product from the product's existing edit form. No creation, rename or delete.
- Set/edit the allocation plan: target percentage per FII product, must sum to 100%, versioned by month like a budget (§6.4) — editing creates a new version effective going forward; correcting the current month's own version replaces it in place.
- Totals above the list: current value, amount contributed and cotas held across the listed FIIs, and the dividends received in the selected month.
- Actual vs planned allocation as one bar per segment (actual filled, planned outlined) with the difference in percentage points, switchable to one bar per ticker (a product with no segment groups under "No segment"). Holdings, dividends and the allocation plan are tabs below it.
- Register a dividend via a dedicated form (amount first, then the FII and its holding, picked for the user when the FII has one open holding, and the date) that creates a transaction with the dividend category (§5.13) and the holding reference — distinct from the generic transaction form (§6.1).
- Dividend history: a list of every dividend transaction (date, ticker, amount), month by month with the Ledger's navigator or over a custom range / all time (§6.16), filterable by one or more tickers, with totals by ticker and by month/year for the chosen period (the ticker filter does not apply to them). No yield or price-derived calculation (§3).

### 6.14 Language / Localization
- Toggle the UI language (English / Portuguese (Brazil)) from the navigation or Settings > Preferences (§6.18); defaults to the browser's reported language on first load (Portuguese unless the browser reports English), persisted per-device thereafter — no account/backend involvement.
- Every label, button, nav item and validation/error message switches with it; so does number, date and money formatting (decimal/thousands separator, date order) — amounts never gain a currency symbol in either language (§3).
- User-entered text (category/account/institution names, transaction descriptions and notes, etc.) is never translated. A migration-seeded row (§5.1's four protected categories, §5.2, §5.8, §5.10's built-in institution, §5.13's segments) displays translated by exact-name match; the fixed entities (§5.2, §5.8, §5.13) are never renamable so stay translated permanently, while a protected category or the built-in institution displays translated regardless of rename since those specific rows can't be renamed either (§5.1, §5.10). An onboarding-accepted or custom category (§6.7) is translated the same way only until renamed, same as any other seeded-but-ordinary row.

### 6.15 Authentication
- A single shared credential (username + password, set via environment variables - the password only as an Argon2 hash, never in plaintext) gates every page and API call — not a per-user account system (§3, §4). Logging in sets a session cookie; logging out clears it. A session stays valid for 30 days of inactivity.
- Required in every environment the app runs in, with no exceptions for local development — the same login screen appears whether the app is reached at `localhost`, over a home network, or through a private overlay network (§7.1).
- Repeated failed login attempts are throttled; past a threshold, further attempts are rejected for a cooldown period rather than retried indefinitely.
- No password reset flow, no "forgot password" email (there is no email anywhere in this app) — the credential is rotated by changing the environment variable and restarting the app ([ADR 0029](adr/0029-session-auth-and-generic-network-binding.md)).

### 6.16 Ledger
One page, the Ledger, replaces the separate Transactions and Transfers pages. It lists transactions and transfers together as one chronological list (newest first), month by month ([ADR 0030](adr/0030-postgres-unaccent-for-accent-insensitive-search.md) for search).
- **Month first.** A `‹ October 2026 ›` navigator with a month picker scopes the list; it defaults to the current month and future months are allowed. An "All time / custom range" choice replaces the month with explicit from/to dates. The whole scope loads at once, capped at 1,000 rows; when more match, a notice says the list is truncated. There is no pagination.
- **Row types are visually distinct.** Each row leads with a tinted avatar (the category's initials, `⇄` for a transfer) named by its type. Income is a teal `+` amount; expense a rust `−` amount; a transfer is a neutral unsigned amount with a `From → To` line and a "Transfer" label where the payment method goes (a buy/sell trade confirmation keeps its Buy/Sell chips). Color is never the only signal (the avatar's name and the sign carry it too). Transfers are never signed, because a sign relative to an account would be wrong for a credit card (§5.5).
- **Filters:** type (All / Income / Expense / Transfer), account (a transfer matches either side; closed accounts included), category, payment method, and text search. Account, category and payment method each take several values, matching any of them. A transfer has no category or payment method (§5.5), so setting either hides transfers; choosing the Transfer type disables both.
- **Text search** matches the description and notes of both transactions and transfers, ignoring case and accents ("cafe" finds "Café"), within the active month or range; an empty result offers a one-click "Search all time". It does not match category, account or product names, and does not highlight.
- **Summary:** income, expense and net for the whole filtered scope (not just the visible rows). Transfers are excluded from all three, consistent with §5.5 (a credit card payment is a transfer, not spend).
- **Days:** rows are grouped under one header per date, which shows that day's net (income minus expense, transfers excluded) over the whole filtered scope, even when the list is truncated.
- **Adding and editing:** the Ledger's **New entry** button opens one **New entry** dialog, on Expense by default. A three-way toggle (Expense / Income / Transfer) switches the type without closing the dialog, keeping the date and the account (a transaction's account is a transfer's "From"); the Category list shows only categories of the chosen type; the existing forms (trade confirmations, fuel details) stay inside it. The amount is the dialog's first, large field. A row's menu holds Edit (the same dialog, with the type fixed) and Delete. Month, range and filters live in the URL, so a link or refresh restores the view.
- **Registering many entries in a row:** a create-only "Add and new" button saves and keeps the dialog open. It keeps the date, the account and the payment method (a plain transfer: date, from and to) and clears the rest; a fuel fill-up also keeps its category, vehicle and fuel type. Required fields carry an asterisk and Enter submits "Add" (closing the dialog), not "Add and new". Every successful create, update and delete anywhere in the app shows a short confirmation toast.
- **Same-day order:** rows of one date appear newest-created first, across transactions and transfers alike.
- **Recurring section:** in month mode, a collapsible section above the list (open by default) gathers the month's recurring entries: transactions confirmed from a template (§5.7, by their stored template link; hand-entered ones stay in the list), pending occurrences due that month (Confirm / Dismiss), and upcoming occurrences, the template months not yet due, computed on read and never stored (read-only). Each row has a status (Confirmed / Pending / Upcoming), rows are in date order, and a header gives the confirmed count and amount and what is still to go. Confirmed rows count in the summary as before; pending and upcoming never do. The filters and text search apply to it through each template's account, category and description; a payment-method or Transfer filter leaves only confirmed rows, and the section hides when empty. It is not shown in custom range / all-time mode or on the account page, where a recurring row carries a recurring icon in the list instead.
- **Account page:** the account detail page shows the same Ledger, scoped to that account, read-only, with the month navigator, summary, day headers and a link to the full Ledger. An `INVESTMENT` account keeps its products section above it and, since it takes no transactions (§5.4), lists only transfers.
- Not in v1 (§9): a running balance per row, user-selectable sort, search on names or tickers, match highlighting. The reports (§6.9) remain the export path.

### 6.17 Goals
A Goals page (`/goals`) lists the user's goals; a goal opens its own page.
- **Goal page.** A summary card shows the progress ring, the allocated value of the target, the status chip and line of the list card, the planned monthly contribution, the three real returns and the notes. Edit and delete sit in the page's menu; deleting frees the goal's allocations and returns to Goals.
- **List.** Each goal is a card with a progress ring and a small projection band from the pessimistic to the optimistic scenario against the target. It shows its progress (allocated value ÷ target, which may exceed 100%), the "target reached" indicator, a status line from the base scenario and a "Show on dashboard" switch. Dated goals come first by target date, then dateless goals by name; archived goals are hidden unless asked for. There is no priority field.
- **Create and edit.** Name, notes, target amount, optional target date (it must be in the future when set or changed), planned monthly contribution, the three real returns, status (on edit) and "Show on dashboard" (default on). All text is bounded.
- **Target helpers.** A "Suggest a target" action only fills the target field and stores nothing: *emergency fund* = N months (default 6) × the average monthly expense of the last 12 full months (months before the first expense are skipped; transfers are not expenses, §5.5); *retirement* = desired monthly income × 12 ÷ withdrawal rate (default 4% a year).
- **Allocation.** On the goal page, the user picks investment products and a percentage for each. The editor shows each product's remaining capacity (computed by the backend) and the unassigned remainder, and rejects a total above 100% for any product across non-archived goals. The product detail page lists, read-only, the goals a product is allocated to.
- **Projection.** One graph shows the progress history (§5.16) and, from a "Today" marker, the pessimistic, base and optimistic lines against the target; a long projection can be cut to the next 1, 2 or 5 years without cutting the history. A table per scenario below it gives: projected value at the target date, surplus or shortfall, the monthly contribution required, and, for a dateless goal, the months until the target is reached. Every value states that it is in today's money and shows the latest snapshot date.
- **Dashboard card.** Any number of goals can be flagged; the card (§6.8) lists them in the same order with a progress bar and one base-scenario status line ("on track", "short by X at <date>", or "reached in 2 years 3 months"), and links to `/goals`. It is hidden when no goal is flagged. One request serves the whole card.
- **Pace and contribution suggestion** ([ADR 0035](adr/0035-goal-estimates-from-history.md)). The goal page's timeline shows the current pace (§5.16) as a fourth grey line labeled "Pace (based on history)" that follows the horizon selector, a fourth table row "Current pace" (value at the date and surplus or shortfall for a dated goal, time to target for a dateless one; no monthly contribution needed), and a note "Pace is based on recorded values, not adjusted for inflation". Without enough history it says "Not enough history for a pace yet." In the goal form, a "Suggest from history" button beside the planned monthly contribution fills it with the 12-month average (§5.16) without saving, and is offered only when editing a goal that has allocations. The dashboard card is unchanged.
- Not in v1 (§9): Monte Carlo simulation, a contribution step-up, linking whole accounts, a stored actual contribution per goal, deriving a return from history, stored allocation history.

### 6.18 Navigation & Appearance
- **Brand.** The logo is an allocation ring (half white, 30% soft white, 20% gold, straight cuts between slices) on a teal tile; it is the favicon and the home-screen icon. Teal is the brand colour, gold the accent; income, expense and transfer keep their sign and icon besides any colour (§6.16). Text uses Inter and headings Manrope, served by the app itself; money columns use tabular figures.
- **Colour mode.** Light and dark, following the system setting until the user picks one, which is remembered on that device.
- **Navigation** ([ADR 0039](adr/0039-navigation-sidebar-rail-and-phone-tab-bar.md)). Desktop: a sidebar grouped Overview (Dashboard, Ledger), Plan (Accounts, Budgets, Recurring, Goals), Invest (Investments, FII portfolio), Track (Fuel, Reports, Activity), then Settings, with language, colour mode and log out at its foot. Tablet: the same items as an icon rail. Phone: a bottom tab bar (Home, Ledger, Investments, More); More holds every other destination and the language, colour mode and log out actions.
- **Settings.** One page with tabs: Categories, Institutions, Vehicles, System values (payment methods, investment categories and segments, read-only) and Preferences (language and colour mode). Each tab has its own address.
- **Sign in.** A centred card with the logo; no other content before sign-in.
- **Dialogs.** A form dialog is a card with its title, a close button and its actions, the required-fields note beside them; on a phone it fills the screen, with the title bar at the top and the actions fixed at the bottom. A confirmation stays a small card at every width and states its consequence where it has one (deleting an account changes past net worth, closing one stops its recurring templates, deleting a goal frees its allocations). On a phone, a page's filters open in a bottom sheet with Clear and Done.
- **Detail pages.** An account, product or goal page has a link up to its list, its actions in one menu and its key figures as tiles; deleting from it returns to the list.

### 6.19 In-App Help
([ADR 0040](adr/0040-in-app-help-as-markdown-articles.md))
- Every page behind sign-in has a "?" button that opens a help panel on that page's article; "All topics" lists the rest, including one on the shared basics (accounts and transfers, credit cards, snapshots, recurring catch-up).
- An article says what the page is for, how to do its main tasks and what is good to know about its rules, in English and Brazilian Portuguese (§6.14). Text and links only.
- The panel sits beside the page on very wide screens, floats over its side on desktop, overlays it on a tablet and fills a phone. It is a reading aid: nothing is stored.

## 7. Technical Design

### 7.1 Stack
- **Backend**: Java, Spring Boot (REST API), built with Gradle.
- **Database migrations**: Flyway.
- **Frontend**: React + TypeScript, built with Vite, Material UI (MUI) for components/theming, React Router for client-side routing.
- **Database**: PostgreSQL, run via Docker (Docker Compose for local dev: db + backend, at minimum).
- **Auth**: single shared-credential session-cookie login (§6.15) gates access — still single-user, no accounts, no per-user permissions ([ADR 0029](adr/0029-session-auth-and-generic-network-binding.md)).
- **Network exposure**: defaults to `localhost` only, same as before, but the bind address is now an environment-level setting — reachable over a LAN, a private overlay network (e.g. Tailscale, WireGuard, or any equivalent — the app doesn't depend on or assume a specific one), or eventually a VPS, is an operator choice rather than something the app hardcodes. TLS termination, if used, is likewise an operator-level concern, not bundled with any particular network tool.

### 7.2 Architecture & Methodology
- **Domain-Driven Design**: entity clusters in §5 map to aggregates/bounded contexts — e.g. Account + Transfer, Budget + BudgetVersion, RecurringTemplate + RecurringTemplateVersion, the Investment* cluster — each with its own consistency rules (e.g. a transfer's two-sided balance update, a budget version's forward-only effective date).
- **Hexagonal Architecture**: domain/application logic isolated from Spring Web/JPA/Postgres specifics behind ports, so the domain model and business rules (net worth calc, versioning, lazy recurring-occurrence catch-up) aren't coupled to framework or persistence details.
- **Test-Driven Design**: domain/business logic (net worth formula, versioning rules, recurring catch-up generation, budget-vs-actual by historical version) driven by tests written first, given how much of this system is rules-based rather than simple CRUD.

- **Derived figures come from the backend** ([ADR 0038](adr/0038-backend-computes-derived-figures.md)): every amount, ratio or percentage shown that is derived from stored data is computed server-side; the frontend formats and draws it (chart geometry and previews of typed values excepted).

### 7.3 Deployment/Runtime
- Local development/usage only. No cloud hosting in scope.
- Postgres data persisted via a Docker volume so data survives container restarts.
- Run on-demand — brought up when the user wants to use it, brought down otherwise — rather than kept always-on. No background job depends on the app being continuously running; anything cycle-based (recurring templates, §5.7) is computed as catch-up on next startup/access instead.

## 8. Open Implementation Details (not blocking, decide during build)

These are low-level choices left to implementation rather than product decisions:
- ~~Exact predefined starter category and payment method lists.~~ Payment method's fixed list decided in F002's spec (§5.2); category's onboarding-suggestion list decided in F035's spec (§5.1, §6.7).
- ~~Category/payment-method deletion/reassignment behavior when transactions reference it.~~ Decided in F002's spec (§6.3).
- Currency precision/rounding rules.
- ~~Exact CSV column ordering/naming and ZIP file naming convention for data export (§6.9).~~ Decided in F013's spec (superseded by F030).
- Exact CSV/PDF column layout and generated-file naming for the Reports feature (§6.9) — decided in F030's spec.

## 9. Future Directions (explicitly out of scope for v1)

- Household/multi-user support with shared or split categories.
- Bank/card auto-sync (Open Finance aggregator) or CSV statement import.
- Multi-currency support.
- Computed investment tracking (cost basis, value derived from quantity × price, gain/loss). Quantity, unit price and taxes are already recorded per buy/sell (§5.5) but nothing is calculated from them; this would build on that data and the manual snapshots.
- Monthly value series grouped by investment category or sub-category (today the series is per product).
- Manual physical assets (real estate, vehicles) in net worth.
- Scheduled or emailed report generation; a multi-month range for the budgets report (§6.9, currently one month at a time); split-adjusted figures in the Investments report (§6.9) once F028/F029 ship.
- Allocation by institution: how much is held at each institution (account balances, `INVESTMENT` accounts included, grouped by `institution_id`; the built-in "No institution" row is just another slice; how credit card balances net against an institution is decided when it is built), as a dashboard pie chart. The data model (§5.10) already supports it as a single grouping over accounts; the query and widget are a later feature.
- Undo/revert from the audit log (§5.12), retention of old entries, and entity-scoped history links from account or transaction pages.
- Loan account type with amortization schedules (beyond the current checking/savings/cash/credit-card/investment types).
- Interest/fee accrual modeling on credit card liabilities.
- Manual bank statement reconciliation (mark an account balance as matched against a real statement as of a date).
- User-editable/custom fuel types (e.g. for electric vehicles) — the fuel type list is fixed for v1 (§5.11).
- Auto-computing `km_since_last_fill` from consecutive odometer readings, or validating `amount` against `liters × price_per_liter` — both are recorded independently and trusted as entered (§5.11).
- Generalizing the FII page (§6.13), the allocation plan and the ticker/segment fields (§5.13) to other ticker-based assets (stocks, ETFs) — the data model is deliberately generic, but the UI and the plan's product-membership validation are FII-only for v1.
- Cash-in-lieu handling for a fractional split remainder ("sobra de desdobramento", §5.14) — recorded as an ordinary transfer for now, not a dedicated field on `InvestmentSplit`.
- Guided import of a whole existing portfolio in one form (one opening position per holding is entered by hand for now, §5.15), or of a broker statement (see the bank/card import entry above).
- Notifications (email/push) for budget overages or pending recurring bills.
- Help inside dialogs, and search over the help articles (§6.19).
- Goal refinements (§5.16, §6.17): a Monte Carlo simulation (probability of reaching a target; it needs a per-goal volatility the app has no data for), a yearly contribution step-up, linking whole accounts (savings, checking) to a goal, storing an actual contribution per goal (only a suggestion computed from trades exists, §6.17), deriving a return from the history (a computed gain/loss, §3; the current-pace line is a pace, not a return), an inflation adjustment of the pace, and storing allocation history so the progress chart can use the split of each past month.
- Income kind refinements (§5.1, §6.8): passive income broken down by category or dividend ticker, a page of its own, a split by kind in the reports, comparing passive income with a retirement goal's desired income, suggesting passive categories during onboarding, and choosing the kind during onboarding.
- Description suggestion refinements (§6.1): suggestions for additional notes, the dividend dialog or pending occurrences; hiding or pinning a suggestion.
- A "due soon" Dashboard tile and upcoming marks on the Recurring page's month strip, from the upcoming occurrences F043 computes (§6.16); today the tile counts pending occurrences only.
- Ledger refinements (§6.16): a running balance column per row, user-selectable sort, text search that also matches category/account/product names or trade-line tickers, and match highlighting.
- Grouping Activity entries that share a request id into one expandable row (§6.12), which would help the snapshot sheet (§6.6), recurring catch-up and cascades alike.
- Additional UI languages beyond English and Brazilian Portuguese (§6.14); server-side/multi-user locale (today it's a single client-side preference, no backend involvement).
- Currency symbol display (§6.14) — tied to the existing no-multi-currency-support non-goal (§3), not introduced by the language toggle.
- Reintroducing user customization of Payment Method, Investment Category/Sub-category, or Investment Segment (§3, §5.2, §5.8, §5.13) if a real gap in a fixed list ever appears ([ADR 0028](adr/0028-fixed-taxonomy-values-and-onboarding-seeded-categories.md)).
