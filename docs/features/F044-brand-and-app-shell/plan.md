# F044 — Action Plan

**Depends on**: F021, F040, F034 (all built). See [ADR 0039](../../adr/0039-navigation-sidebar-rail-and-phone-tab-bar.md).

Branch `feature/f044-brand-and-app-shell`. Frontend only. Theme and fonts first, so every later step is checked against the final look; then the shell, which F045 and F046 build on; Settings, sign-in and onboarding last, since nothing else depends on them.

## Phase 0 — Decision record
- [ ] Write `docs/adr/0039-navigation-sidebar-rail-and-phone-tab-bar.md`, add its row to `docs/adr/README.md` and note the amendment in ADR 0019's status (done with this spec).
- [ ] Update `docs/PRD.md` §6.18 Navigation & Appearance (done with this spec).

## Phase 1 — Frontend: brand, theme and fonts
- [ ] Add `@fontsource-variable/inter` and `@fontsource-variable/manrope`; import both in `src/main.tsx`.
- [ ] Test first, `src/theme.test.ts`: light and dark primary, background, paper and error colours; h1-h4 use `'Manrope Variable'`, body uses `'Inter Variable'`; `tabular-nums` on body and table cells; the existing coarse-pointer and reduced-motion overrides still present.
- [ ] Implement `src/theme.ts`.
- [ ] Test first, `Logo`: accessible name "My Finances" by default, `aria-hidden` when decorative, `mono` variant draws no tile.
- [ ] Implement `src/components/brand/Logo.tsx`; replace `public/favicon.svg`; add `public/apple-touch-icon.png` (180 x 180, opaque) and the `index.html` `apple-touch-icon` and `theme-color` tags.
- [ ] `scripts/verify.sh frontend`.

## Phase 2 — Frontend: shell and New entry
- [ ] Test first, `navItems.ts`: groups and order; `activeNavItem` for `/`, `/ledger?month=…`, `/accounts/42`, `/investments/snapshots`, `/investment-products/7`, `/goals/3`, `/settings/vehicles`.
- [ ] Implement `src/components/layout/navItems.ts` and the width constants in `layoutSx.ts`.
- [ ] Test first, `Layout`: desktop band renders the sidebar with group headings and footer actions and no top bar; tablet band renders the rail with an `aria-label` per item; phone band renders the top bar with the page title and the tab bar; More opens the sheet with the other destinations and closes on navigation and Escape; the active item carries `aria-current="page"`.
- [ ] Implement `Sidebar`, `NavRail`, `TabBar`, `MoreSheet`, `PhoneTopBar`, `NavFooterActions` and the new `Layout`; move the toast offsets.
- [ ] Test first, `NewEntryProvider`: `open()` shows the dialog on Expense, `open({ type: 'INCOME' })` on Income, a preset category reaches the form, closing unmounts the dialog, saving shows the success toast and leaves the route unchanged.
- [ ] Implement `src/providers/newEntry/` and mount it in `App.tsx`; add the button to `PageHeader` (`sm` and up) and wire the centre tab; switch `LedgerPage`'s add button and preset hand-off to `useNewEntry()`; `LedgerPage` tests pass.
- [ ] i18n keys in `common` (en, pt-BR); remove the System values nav keys.
- [ ] `scripts/verify.sh frontend`.

## Phase 3 — Frontend: Settings, sign-in, onboarding
- [ ] Test first, `SettingsPage`: each `/settings/<tab>` URL selects its tab and renders its list; `/settings` redirects to Categories; arrow keys move between tabs; the System values tab shows the three lists; Preferences changes language and colour mode.
- [ ] Implement `src/features/settings/SettingsPage.tsx`, the `embedded` prop on the six list pages, the routes in `lazyPages.ts` / `AuthenticatedRoutes.tsx`.
- [ ] Test first, `LegacyRedirects`: the three old System values URLs land on `/settings/system-values` with their anchor.
- [ ] Implement the redirects.
- [ ] Restyle `LoginPage` and `OnboardingPage` / `CategorySuggestionsStep`; their tests pass with updated selectors only.
- [ ] e2e: `shell.spec.ts` (per viewport project: the right navigation shape, New entry from the Dashboard), `settings.spec.ts` (tab URLs, redirects), `login.spec.ts`, `onboarding.spec.ts`.
- [ ] `scripts/verify.sh frontend e2e`.

## Phase 4 — Docs
- [ ] `docs/conventions/frontend-structure.md`: `providers/newEntry`, `components/brand`, the Settings page tabs.
- [ ] `docs/features/README.md` row verified against what was built, and F044 removed from its "Status" list.
- [ ] `CHANGELOG.md` entry under `[Unreleased]` (`docs/conventions/release.md`).

## Verification
- [ ] Desktop (1440px), dark mode: the grouped sidebar with the logo, the active item highlighted, footer with language, colour mode and log out; no top bar. Matches `mocks/shell-desktop.png`.
- [ ] Tablet (834px): the icon rail; hovering or focusing an item shows its label; matches `mocks/shell-tablet.png`.
- [ ] Phone (390px): top bar with the page title, tab bar with Home, Ledger, New entry, Investments, More; More opens the sheet with the rest and the three actions; matches `mocks/shell-mobile.png`.
- [ ] From the Dashboard, the Budgets page and an account page, press New entry, add an expense: the toast shows and the page stays where it was.
- [ ] Open `/accounts/<id>`: Accounts is highlighted. Open `/investments/snapshots`: Investments is highlighted.
- [ ] Open `/settings`: lands on Categories. Open `/settings/payment-methods`: lands on System values with payment methods in view. Browser back returns to the previous tab.
- [ ] Switch to light mode and Portuguese from Preferences: the whole app follows, and the choice survives a reload.
- [ ] Log out: the sign-in card shows the logo and no side panel. Sign in again.
- [ ] Network panel: the fonts load from the app's own origin, no request to a third party; no CSP violation in the console.
- [ ] Add the app to an iPhone home screen (or check `/apple-touch-icon.png` serves a 180 x 180 PNG): the teal tile icon.
- [ ] `scripts/verify.sh frontend e2e` all green.
