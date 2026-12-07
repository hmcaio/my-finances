# F044 — Brand and App Shell

## Summary
The first of three slices of the UI redesign (F044-F046). It gives the app a logo, a teal and gold theme, self-hosted fonts and a new shell: a grouped sidebar on desktop, an icon rail on tablets and a bottom tab bar on phones, an app-wide **New entry** action, one Settings page with tabs, a centred sign-in card and a restyled onboarding. Every page picks up the theme and the shell; page bodies are redesigned in F045 and F046.

Implements [ADR 0039](../../adr/0039-navigation-sidebar-rail-and-phone-tab-bar.md) (navigation, amending [ADR 0019](../../adr/0019-responsive-layout-strategy.md)) and PRD §6.18. Design source: the mocks for this slice are in [`mocks/`](mocks/) (shell with the phone More sheet, Settings, sign-in, onboarding, and light-mode renders of the F045 Dashboard and F046 Investments mocks), with shared assets in [`../_mocks/`](../_mocks/README.md).

Frontend only: no backend change.

## Scope
- Frontend: `Logo` component, `favicon.svg` and `apple-touch-icon.png`, the theme in `src/theme.ts`, Inter and Manrope fonts from `@fontsource-variable`, the three navigation shapes in `Layout`, a `NewEntryProvider` that opens the F040 dialog from anywhere, `SettingsPage` with five tabs and redirects for the old Settings URLs, the sign-in card, the onboarding restyle, i18n (en, pt-BR), unit and e2e tests.
- Docs: ADR 0039 (written with this spec), PRD §6.18, `docs/conventions/frontend-structure.md` (the new provider and the Settings page), `docs/features/README.md`.
- Out of scope: see [Non-goals](#non-goals).

## Decisions
See ADR 0039 for the navigation rationale. Implementation-level decisions not already in the ADR:

| Decision | Why |
|---|---|
| Logo: a rounded teal tile (`#0F766E`) holding a ring split 50 / 30 / 20 (white, white at 55% opacity, gold `#FBBF24`), with straight cuts at 12, 6 and about 2 o'clock. One component, `src/components/brand/Logo.tsx`, draws it as inline SVG with props `size` and `variant: 'tile' \| 'mono'` (mono: no tile, ring in `currentColor`). The wordmark beside it is text, not SVG. | Inline SVG takes the theme colours and needs no request. A text wordmark is translatable and scales with the font; an image would not. The geometry is fixed in the canvas board LogoFinal. |
| `public/favicon.svg` replaces the Vite default with the tile logo; `public/apple-touch-icon.png` is 180 x 180, the tile on an opaque teal square (no transparency), linked from `index.html` with `<link rel="apple-touch-icon" href="/apple-touch-icon.png">`. No web app manifest. | iOS uses the apple-touch-icon for a home-screen shortcut and looks for `/apple-touch-icon.png` when no link is given; 180px is the size Apple's examples use for current iPhones. A manifest would only matter for an installable PWA, which is not a goal. |
| Theme: primary `#0F766E` (light) / `#2DD4BF` (dark); secondary gold `#FBBF24`; error rust `#B93815` (light) / `#FDA29B` (dark); background `#F6F7F9` / `#0B1220`; paper `#FFFFFF` / `#121A2B`; divider `#E4E7EC` / `#1F2A3F`; text `#101828` / `#F2F4F7`, secondary text `#475467` / `#98A2B3`. `shape.borderRadius` 10; `MuiCard` and `MuiPaper` outlined variant radius 16, no shadow, 1px divider border. | The canvas palette. A light primary that dark mode reuses fails contrast on `#0B1220`, so dark gets its own tint. Cards with a border and no shadow read the same in both modes. |
| Fonts: Inter for text, Manrope (700-800) for headings h1-h4 and the wordmark, both from `@fontsource-variable/inter` and `@fontsource-variable/manrope`, imported once in `src/main.tsx` (`import '@fontsource-variable/inter'`). Family names in the theme: `'Inter Variable'` and `'Manrope Variable'`, each followed by `system-ui, sans-serif`. | Self-hosted, so the CSP in `frontend/nginx.conf` (`default-src 'self'`, no `font-src`) stays as is; Google Fonts would need `font-src` and `style-src` exceptions and send every page view to a third party. The packages split each font by `unicode-range`, so the browser downloads only the subsets a page uses. |
| Amounts use tabular figures: `fontVariantNumeric: 'tabular-nums'` on the `body1`, `body2` and `h*` variants and on `MuiTableCell`. | Columns of amounts line up without monospace. Inter supports `tnum`. |
| Colour mode stays as today (`ColorModeProvider`: the stored choice, else `prefers-color-scheme`); the toggle moves to the sidebar or rail footer, the More sheet and the Preferences tab. | Already settled behaviour; only where the toggle lives changes. |
| Navigation items are one list, `src/components/layout/navItems.ts`: `{ key, labelKey, path, icon, group }` with groups `overview`, `plan`, `invest`, `track` and the Settings entry. The sidebar, the rail, the tab bar and the More sheet all render from it; the tab bar picks `dashboard`, `ledger`, `investments` and More holds the rest. Icons from `@mui/icons-material`: `SpaceDashboardOutlined`, `ReceiptLongOutlined`, `AccountBalanceOutlined`, `PieChartOutline`, `EventRepeatOutlined`, `FlagOutlined`, `ShowChartOutlined`, `ApartmentOutlined`, `LocalGasStationOutlined`, `DescriptionOutlined`, `HistoryOutlined`, `SettingsOutlined`. | One source keeps the four shapes in step. The icon package is already a dependency. |
| An item is active when the path matches it or starts with its path followed by `/` (`/accounts/42` lights Accounts, `/investments/snapshots` Investments, `/investment-products/:id` Investments, `/goals/:id` Goals, `/settings/*` Settings). The active item has `aria-current="page"`. | Detail pages keep their parent visible as the current place. |
| Layout widths: sidebar 248px, rail 72px, tab bar 64px plus `env(safe-area-inset-bottom)`; the page content gets matching padding so nothing hides under a fixed bar. `DRAWER_WIDTH` in `layoutSx.ts` becomes `SIDEBAR_WIDTH` and gains `RAIL_WIDTH` and `TAB_BAR_HEIGHT`. | Fixed numbers let `PageContainer` and the success toast position themselves without measuring. |
| The phone top bar (56px) shows the logo mark and the current page title, read from the active nav item (a detail page shows its parent's label). It does not scroll away. | The title replaces the AppBar's job on the smallest screens; a scroll-away bar would add a scroll listener for 56px. |
| More is a bottom `Drawer` (`anchor="bottom"`, `variant="temporary"`) with the remaining destinations as a 3-column grid of icon tiles, then language, colour mode and log out. It closes on navigation and on Escape. | A sheet rises from the tab bar the user just tapped. The tiles fit nine destinations without scrolling on a 390px phone. |
| New entry: `src/providers/newEntry/NewEntryProvider.tsx` and `useNewEntry()` → `{ open(options?: { type?, presetCategoryId? }) }`. The provider renders the F040 `EntryDialog` (expense by default) when open, loaded with `lazyNamed(() => import('../../features/ledger/components/EntryDialog'), 'EntryDialog')` inside its own `Suspense`. On `sm` and up, `PageHeader` ends its actions with a "New entry" button (primary, `AddIcon`), so it sits in the same place on every page; the phone tab bar's centre tab calls `open()` instead. `LedgerPage`'s own add button and its `presetCategoryId` hand-off call `useNewEntry().open(...)` instead of mounting a second dialog; edit dialogs stay on the page. | One dialog instance for the whole app, so Ledger and the global action cannot drift. Lazy-loading keeps the dialog's form code out of the shell chunk (issue #94). A provider in `src/providers` matches the other app-wide contexts; importing a feature component from there is allowed by the ESLint layering rule, which restricts only HTTP functions. |
| Settings: `src/features/settings/SettingsPage.tsx` with MUI `Tabs` (scrollable on phones): Categories, Institutions, Vehicles, System values, Preferences. Routes `/settings/categories`, `/settings/institutions`, `/settings/vehicles`, `/settings/system-values`, `/settings/preferences`; `/settings` redirects to `/settings/categories`. Each tab's body is the existing page component rendered without its own `PageHeader` (an `embedded` prop). | A tab per URL keeps deep links and the browser back button working. Reusing the pages keeps their tests and behaviour. |
| System values tab: the three read-only lists (payment methods, investment categories, investment segments) as three `PageSection`s on one tab. `/settings/payment-methods`, `/settings/investment-categories` and `/settings/investment-segments` redirect to `/settings/system-values#<list>` in `LegacyRedirects.tsx`. | They are short, read-only, and rarely opened (ADR 0028); one tab replaces F034's collapsible nav group. Old bookmarks keep working. |
| Preferences tab: language (English / Português) and colour mode (Light / Dark) as radio groups, wired to `useLocale` and `useColorMode`. | The same two settings as the footer, in a place a new user looks for them. No new preference is stored. |
| Sign in: a centred card (max width 400px) with the logo lockup above the form, on the page background; language and colour mode links under the card. No side panel. | The canvas Login board. Fewer elements before the first field. |
| Onboarding: the same centred card style with a two-step indicator (Account, Categories); the category step shows suggestions as toggle chips grouped Expense / Income, preselected as today, and the finish button states the count ("Finish · 8 categories"). Behaviour, suggestions and requests unchanged. | Restyle only; the F011 / F035 flow stays. |
| Toast position: from `lg`, bottom-left beside the sidebar; on tablet, bottom-left beside the rail; on phones, above the tab bar. | ADR 0039 consequence: the toast must not cover the tab bar or the rail. |

## Frontend
- `package.json`: add `@fontsource-variable/inter` and `@fontsource-variable/manrope` (OFL-1.1).
- `src/main.tsx`: the two font imports, before `./index.css`.
- `index.html`: the apple-touch-icon `<link>`; `<meta name="theme-color">` for light (`#F6F7F9`) and dark (`#0B1220`) with `media="(prefers-color-scheme: …)"`.
- `public/favicon.svg` (new artwork), `public/apple-touch-icon.png` (new, 180 x 180, exported from the same SVG). `public/icons.svg` stays if still referenced, else removed.
- `src/theme.ts`: palette, typography, `shape`, component overrides per the Decisions table; the existing coarse-pointer and reduced-motion overrides stay. `src/theme.test.ts` asserts both modes' primary, background and the heading font family.
- `src/components/brand/Logo.tsx` (+ test: renders an `img` role with the accessible name "My Finances" when not decorative, `aria-hidden` when `decorative`).
- `src/components/layout/navItems.ts`: the list and `activeNavItem(pathname)` (+ test for the matching rule above).
- `src/components/layout/Layout.tsx`: renders `Sidebar` (`lg`+), `NavRail` (`sm`-`lg`) or `PhoneTopBar` + `TabBar` (below `sm`) from `useBreakpointBand()`; the AppBar, hamburger and temporary drawer go. New siblings in `src/components/layout/`: `Sidebar.tsx`, `NavRail.tsx`, `TabBar.tsx`, `MoreSheet.tsx`, `PhoneTopBar.tsx`, `NavFooterActions.tsx` (language, colour mode, log out). The skip link to `#main-content` and `BackupStatusBanner` stay. `Layout.test.tsx` covers each band's shape, the active item, More opening and closing, and the footer actions.
- `src/components/layout/layoutSx.ts`: the width constants above; `PageContainer` uses them.
- `src/components/layout/PageHeader.tsx`: the New entry button from `sm` up (+ test: present on tablet and desktop, absent on phones where the tab bar has it).
- `src/providers/newEntry/NewEntryProvider.tsx`, `useNewEntry.ts` (+ test: `open()` shows the dialog as Expense, `open({ type: 'INCOME' })` as Income, closing unmounts it). Mounted in `App.tsx` inside the authenticated tree.
- `src/features/ledger/LedgerPage.tsx`: its add button and preset hand-off use `useNewEntry()`; its edit dialogs unchanged.
- `src/features/settings/SettingsPage.tsx` (+ test: tab per URL, `/settings` → categories, keyboard tab navigation). `CategoriesPage`, `InstitutionsPage`, `VehiclesPage` and the three read-only list pages gain an `embedded` prop that drops their `PageHeader`.
- `src/routes/lazyPages.ts`, `AuthenticatedRoutes.tsx`: `/settings` and `/settings/:tab` to `SettingsPage`; the six old Settings routes go. `LegacyRedirects.tsx` (+ test): the three system-value redirects.
- `src/features/auth/LoginPage.tsx`, `src/features/onboarding/OnboardingPage.tsx` and `CategorySuggestionsStep.tsx`: restyle per the Decisions table; existing tests pass, with selectors updated only where the markup changed.
- i18n `common` namespace in `en` and `pt-BR`: `nav.group.overview|plan|invest|track` ("Overview" / "Visão geral", "Plan" / "Planejar", "Invest" / "Investir", "Track" / "Acompanhar"), `nav.newEntry`, `nav.more`, `nav.home`, `nav.settings`, `settings.tabs.*`, `settings.preferences.*`; the System values group keys go. The locale parity test covers them.
- e2e: `e2e/shell.spec.ts` checks the sidebar on the desktop project, the rail on tablet and the tab bar plus More on the phone project, and that New entry opens the dialog from the Dashboard on each; `e2e/settings.spec.ts` follows the tab URLs and the three redirects; `e2e/login.spec.ts` and `e2e/onboarding.spec.ts` updated for the new markup.

## Docs
- [ADR 0039](../../adr/0039-navigation-sidebar-rail-and-phone-tab-bar.md) and its row in `docs/adr/README.md`; ADR 0019's status notes the amendment (written with this spec).
- `docs/PRD.md` §6.18 Navigation & Appearance (written with this spec).
- `docs/conventions/frontend-structure.md`: `newEntry/` in the providers list; `src/components/brand`; the Settings page hosting the settings lists as tabs.
- `docs/features/README.md`: row and "Status" list.
- CHANGELOG: entry ships with the implementing PR (root CLAUDE.md).

## Non-goals
- Redesigning page bodies (Dashboard, Ledger, Accounts and the rest): F045 and F046.
- A "follow system" colour-mode choice in Preferences: today's behaviour (stored choice, else system) is kept.
- A web app manifest, offline support or install prompts.
- Changing the CSP.
- New preferences (currency, date format, first day of week).
- Pages without a mock (account detail, product detail, goal detail, snapshot sheet, other dialogs) get the theme and shell only.

## Open questions
- unverified - confirm during implementation: iOS Safari ignores an SVG favicon and falls back to the apple-touch-icon for tab icons and bookmarks.
- Whether `public/icons.svg` is still referenced anywhere; remove it if not.

## Dependencies
F021 and ADR 0019 (breakpoint bands, `useBreakpointBand`, cards below `sm`), F040 (the New entry dialog), F034 and ADR 0028 (the read-only System values lists), F033 (i18n), F011 and F035 (onboarding and its category step), F036 (login). Touches without changing behaviour: every page (theme and shell only), the success toast (position only).
