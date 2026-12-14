# F047 — In-App Help

## Summary
A user manual inside the app. A "?" button on every page opens a panel with that page's article, and the panel lists every other topic. It replaces the (i) button, its popover and the three explanatory footnotes on Settings.

Implements [ADR 0040](../../adr/0040-in-app-help-as-markdown-articles.md) and PRD §6.19. It also takes over findings 6, 7 and 11 of issue #377. Design source: the mocks in [`mocks/`](mocks/) (the panel floating, docked, on a tablet and on a phone, and the topic list; shared assets in [`../_mocks/`](../_mocks/README.md)).

Frontend and CI only: no backend change, no migration.

## Scope
- Frontend: `src/help/` (topics and articles), `src/components/help/` (button, panel, article renderer), the panel's place in `Layout`, removal of `PageHeader`'s `info` and of the Settings footnotes, i18n (en, pt-BR), unit and e2e tests.
- CI: the `changes` job treats files under `frontend/src/` as code.
- Docs: ADR 0040 (written with this spec), PRD §6.19 and §9, `docs/conventions/frontend-help.md` (new), root `CLAUDE.md`, `docs/features/README.md`.
- Out of scope: see [Non-goals](#non-goals).

## Decisions
See ADR 0040 for the format and panel rationale. Implementation-level decisions not already in the ADR:

| Decision | Why |
|---|---|
| Topics (20): `basics` (shared concepts, no page), `dashboard`, `ledger`, `accounts`, `account`, `budgets`, `recurring`, `goals`, `goal`, `investments`, `record-snapshots`, `investment-product`, `fii`, `fuel`, `reports`, `activity`, `settings-categories`, `settings-institutions`, `settings-vehicles`, `settings-system-values`. `/settings/preferences` has no article: its "?" opens the topic list. | One per page a user can be on. Detail pages behave unlike their lists, so they get their own. Preferences is two radio groups. |
| An article is about one screen: a first paragraph saying what the page is for, then `## How to` and `## Good to know` (`## Como fazer`, `## Bom saber` in pt-BR). `basics` may use other headings. The article has no `#` title; the panel prints the topic title. | A fixed shape keeps articles short and comparable. Titles in translation files let the topic list render without loading any article. |
| The first paragraph is written for a user: no words such as "versioned", "taxonomy" or "derived" without saying what they mean for them. | Issue #377 finding 7. |
| The panel is not part of the address, and starts closed after a reload. | Same as dialogs. Trade-off: on a phone, Back leaves the page (which closes the panel) instead of only closing the panel. |
| Width bands: from 1536px (MUI `xl`) the panel is docked and the page narrows by its width; 1200-1535px it floats over the right side with no backdrop; 600-1199px it overlays with a backdrop; below 600px it is full screen. Width 360px (full width on a phone). | Layouts switch on window width, not content width. Docking at 1280px would leave about 620px for a page drawing its desktop columns; at 1536px about 880px remain. |
| From 1200px, a change of page keeps the panel open on the new page's article. Below 1200px, a change of page closes it. A chosen topic or the topic list is forgotten on a change of page. | The non-blocking panel is a companion to the page; the blocking one is in the way once the user moves on. |
| The "?" button sits where the (i) sat: beside the page title, or at the end of the phone's top bar where the bar names the page. It is on every page behind the shell, not on sign-in, onboarding or inside dialogs. | Same place everywhere. The (i) beside a sub-page's own title is kept (issue #377). |
| The topic is derived from the path, not passed by pages. | A page cannot point at the wrong article, and a new route is one entry in one table. |
| Links in articles: `#<topic-id>` opens that topic in the panel; a link starting with `/` navigates in the app and ends with an arrow (not in the mocks), so it is told apart before the click; other links are not allowed. | `react-markdown` clears URLs with unknown protocols, so a custom `help:` scheme would not survive. Fragment and path links pass through unchanged. |
| No search; the topic list has `basics` first, then the topics grouped and ordered like the navigation. | Twenty entries fit one list. |
| Whoever implements the feature drafts both languages from the app's behaviour, and the user reviews the text in the PR. | The articles must describe what the app does, not what the old one-paragraph texts said (the Fuel one promised a figure the page does not show). |

## Frontend
- `package.json`: add `react-markdown` (MIT).
- `src/help/topics.ts` (new): `TopicId`, the ordered topic list `{ id, titleKey, group }` and `topicForPath(pathname): TopicId | null` (`null` for the topic list), matching detail routes (`/accounts/:id`, `/goals/:id`, `/investment-products/:id`) and Settings tabs.
- `src/help/articles.ts` (new): `loadArticle(locale, topic): Promise<string>` over `import.meta.glob('./content/*/*.md', { query: '?raw', import: 'default' })`, one chunk per file.
- `src/help/content/{en,pt-BR}/<topic>.md` (new): 40 files.
- `src/providers/help/` (new): `HelpProvider` and `useHelp()` holding `open`, `selected` (`TopicId | 'index' | null`, `null` follows the page), `openHelp()`, `close()`, `select()`. Mounted in `Layout`; resets on a change of pathname per the Decisions table.
- `src/components/help/HelpButton.tsx` (new): `HelpOutlineIcon` button named "Help", `aria-expanded`, toggles the panel. It portals itself into `TopBarSlotContext` when the context has a slot.
- `src/components/help/HelpPanel.tsx` (new): MUI `Drawer` anchored right, `variant="persistent"` from 1200px and `"temporary"` below. Header: topic title, "All topics", close. A labelled `aside` / dialog; focus moves into it on open and back to the button on close; Escape closes it. Lazy-loads `HelpArticle.tsx`, which renders `react-markdown` with `components.a` mapped to the two link kinds and `skipHtml`. States: skeleton while the article loads, `LoadFailedNotice` with Retry if the chunk fails. A browser keeps a failed `import()` until a reload, so the message also says to reload.
- `src/hooks/useBreakpointBand.ts`: add `useIsWide()` (`theme.breakpoints.up('xl')`); it stays the only file importing `useMediaQuery`.
- `src/components/layout/Layout.tsx`: render `HelpPanel`; when docked and open, pad the content column by the panel width. `layoutSx.ts`: `HELP_PANEL_WIDTH = 360`.
- `src/components/layout/PageHeader.tsx`: delete `info` and `PageInfo`; render `HelpButton` beside an `h1` (never beside an `h2`).
- `SettingsPage`: shows `HelpButton` beside its `h1` (it does not use `PageHeader`). `src/components/layout/DetailHeader.tsx` does the same for the account, goal and investment product pages, which have the button once their record has loaded.
- Remove: every `info=` prop, `ReadOnlyNameListPage`'s `description` prop, the footnotes of `CategoriesPage`, `InstitutionsPage` and `VehiclesPage`, and the translation keys that only fed them (`pageInfo.label`, the page `description` / `subtitle` keys, `sheet.description`, `categories:footnote`). Rules those texts stated move into the articles. Other footnotes, notes and field hints stay.
- i18n: a new `help` namespace (button, panel, "All topics", load error, the 20 topic titles) in `en` and `pt-BR`.

## CI
- `.github/workflows/ci.yml`, `changes` job: a path under `frontend/src/` counts as code before the `*.md` rule is applied, so `code` and `images` are both true. Update the comment there, the docs-only sentence in root `CLAUDE.md` and in `docs/conventions/tooling.md`.

## Testing
- `topics.test.ts`: every `<Route>` path of `AuthenticatedRoutes` that is not a redirect resolves to a topic or, for Preferences, to the list.
- `articles.test.ts`: each topic has a file in both locales; both have the same number of `##` headings; no image or raw HTML; every `#id` names a topic and every `/path` matches a route.
- `HelpPanel` tests with `setViewportWidth`: variant per band, topic follows the route, link kinds, close-on-navigation below 1200px, focus return, load failure.
- `e2e/help.spec.ts` replaces `e2e/page-info.spec.ts`: on every route and viewport project the button opens the panel within the viewport, with no horizontal overflow; a 1600px viewport checks that the docked panel does not cover the page.

## Docs
- ADR 0040 and its index row; PRD §6.19 and two §9 lines (written with this spec).
- New `docs/conventions/frontend-help.md` (where articles live, their shape, link kinds, adding a page) and its row in `docs/conventions/README.md`.
- `docs/conventions/frontend-components.md`: the `PageHeader` entry (no `info`; the button is built in). `docs/conventions/frontend-structure.md`: `src/help`, `components/help`, `providers/help`.
- Root `CLAUDE.md`: a user-visible change updates its help article in the same PR.
- `docs/features/F044-brand-and-app-shell/spec.md`: one line saying the (i) button and Settings footnotes were replaced by F047.
- CHANGELOG: the entry ships with the implementing PR.

## Non-goals
- Help inside dialogs: field hints cover forms. An open dialog dims the whole window, so a docked panel stays visible beside it but cannot be scrolled until it closes.
- Search over articles (PRD §9).
- Screenshots or videos: two languages and four widths of each, stale at the next redesign.
- A menu entry, a keyboard shortcut or a `/help` page: "All topics" in the panel reaches everything.
- Onboarding and sign-in: onboarding keeps its own guidance.
- Editing or user notes on articles.

## Open questions
None.

## Dependencies
F033 (locales), F044 (shell, top bar slot, Settings tabs), F021 (breakpoint bands). Issue #377: its findings 6, 7 and 11 are done here; the rest are independent. Replaces F044's (i) button and Settings footnotes; touches every page's header without changing what the page does.
