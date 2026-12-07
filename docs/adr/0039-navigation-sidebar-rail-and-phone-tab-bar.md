# 0039. Navigation: grouped sidebar on desktop, icon rail on tablet, bottom tab bar on phones

Status: Accepted (amends [0019](0019-responsive-layout-strategy.md))
Date: 2026-12-07

## Context
[ADR 0019](0019-responsive-layout-strategy.md) chose one navigation pattern for every width below `lg`: an AppBar hamburger opening a temporary drawer. It rejected a bottom navigation bar because the app has about twelve destinations, too many for a bar without an overflow menu.

The redesign (F044) regroups the navigation. Using the app on a phone shows that almost every visit goes to the same few places (Dashboard, Ledger, Investments), and each of those costs two taps behind the hamburger. Settings, which had six sidebar items of its own (Categories, Institutions, Vehicles and the three System values lists), becomes one page with tabs, so the sidebar shrinks to twelve items in four groups.

## Decision
- **Desktop (`lg`, 1200px and up): a permanent sidebar**, grouped Overview (Dashboard, Ledger), Plan (Accounts, Budgets, Recurring, Goals), Invest (Investments, FII portfolio), Track (Fuel, Reports, Activity), then Settings. The logo sits at the top; language, colour mode and log out move from the AppBar to the sidebar footer. There is no AppBar at this width.
- **Tablet (`sm` to `lg`, 600-1199px): a permanent icon rail**, the same items as icons only, each with its label as a tooltip and `aria-label`, the logo mark on top and the same footer actions.
- **Phone (below `sm`): a bottom tab bar** with Home, Ledger, Investments and More, plus a slim top bar with the logo and the page title. **More** opens a sheet with every other destination and the language, colour mode and log out actions. The overflow menu ADR 0019 objected to is accepted here, because the three fixed destinations cover most visits and More replaces the hamburger one-for-one.
- **New entry stays on the Ledger.** The shell has no add action of its own, at any width; the Ledger's New entry button (F040) is the place to add an entry.
- **Settings is one page with tabs** (Categories, Institutions, Vehicles, System values, Preferences). Each tab has its own URL (`/settings/<tab>`); the three read-only System values lists share one tab, and their old URLs redirect to it.
- **Day-grouped lists are row lists at every width.** The Ledger, the account page's ledger and Activity show one card per day, its date header above the card, holding one row per entry (icon, two lines of text, amount on the right). The same rows serve phones, so these lists do not use `ResponsiveTable`; F043's Recurring section on the Ledger uses the same rows in its own card.
- The breakpoint bands stay those of ADR 0019 (`useBreakpointBand()`); only what `Layout` renders in each band changes.

## Alternatives considered
- **Keep the hamburger drawer below `lg`** (ADR 0019 as is). Cheapest, but keeps every frequent destination two taps away on a phone and gives tablets no visible navigation at all.
- **The full sidebar on tablets too.** It takes 248px of an 834px screen; the icon rail takes 72px.
- **A bottom tab bar on tablets.** Tablets are used in both orientations and closer to desktop use; a rail keeps the same left-side position as the desktop sidebar.
- **An app-wide New entry action** (a header button on every page, a centre tab on phones). Saves a trip to the Ledger, but puts the same button on every page and a fifth slot in the tab bar; adding stays a Ledger task.
- **Keeping the Settings items in the sidebar.** Six rarely used items in the main navigation was the reason for F034's collapsible System values group; one Settings entry with tabs removes the need for it.

## Consequences
- ADR 0019's "Nav" bullet and its "bottom navigation bar" alternative are superseded, and its rule that every list page uses `ResponsiveTable` no longer covers the day-grouped lists above; its breakpoints, cards-over-tables rule, shared primitives and geometry-only e2e stay as they are.
- `Layout` renders three navigation shapes instead of two, and the Playwright shell spec checks the right one per viewport project.
- The success toast's position (beside the permanent drawer from `lg`, at the top on phones) is re-checked against the tab bar and rail.
- More is a second level on phones: anything not among the three fixed destinations is two taps away there, as before.
- F034's collapsible "System values" nav group is removed; the lists stay browsable on the Settings page.
