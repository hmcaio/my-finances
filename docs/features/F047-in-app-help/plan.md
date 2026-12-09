# F047 — Action Plan

**Depends on**: F033, F044. See [ADR 0040](../../adr/0040-in-app-help-as-markdown-articles.md).

Branch `feature/f047-in-app-help`. CI first, so the first article commit is already tested; then topics and one article, the panel, the other articles, and last the removal of the (i), so no page is ever without help.

## Phase 1 — CI
- [ ] `.github/workflows/ci.yml` `changes` job: paths under `frontend/src/` count as code (`code` and `images`) even when they end in `.md`; update its comment, root `CLAUDE.md` and `docs/conventions/tooling.md`.

## Phase 2 — Frontend: topics and the panel
- [ ] Write tests for `src/help/topics.ts` (every route of `AuthenticatedRoutes` resolves; detail routes, Settings tabs, Preferences gives the list), then implement.
- [ ] Add `react-markdown`; implement `src/help/articles.ts` and the `en` and `pt-BR` `ledger.md`.
- [ ] Add the `help` i18n namespace in both locales.
- [ ] Test first: panel follows the route; `#topic` and `/path` links; "All topics" order; close on navigation below 1200px and not from it; variant per band; focus return; load failure with Retry.
- [ ] Implement `src/providers/help/`, `components/help/HelpPanel.tsx`, `HelpArticle.tsx`, `useIsWide()`, `HELP_PANEL_WIDTH` and the `Layout` wiring.
- [ ] Implement `components/help/HelpButton.tsx`, beside the (i) for now, and on the four pages without `PageHeader`.

## Phase 3 — Content
- [ ] Write tests for the articles (a file per topic and locale, equal `##` counts, no image or HTML, links resolve), then write `basics.md` in both locales.
- [ ] Articles for `dashboard`, `accounts`, `account`, `budgets`, `recurring`, from the running app, both locales.
- [ ] Articles for `goals`, `goal`, `investments`, `record-snapshots`, `investment-product`, `fii`, both locales.
- [ ] Articles for `fuel`, `reports`, `activity` and the four Settings topics, both locales.

## Phase 4 — Remove the (i) and footnotes
- [ ] Delete `PageHeader`'s `info` and `PageInfo`, every `info=` prop, `ReadOnlyNameListPage`'s `description`, the three Settings footnotes and the translation keys only they used; update their tests.
- [ ] Replace `e2e/page-info.spec.ts` with `e2e/help.spec.ts`, including the 1600px docked check.
- [ ] `scripts/verify.sh frontend e2e`.

## Phase 5 — Docs
- [ ] `docs/conventions/frontend-help.md` and its index row; update `frontend-components.md` and `frontend-structure.md`.
- [ ] Root `CLAUDE.md`: a user-visible change updates its help article in the same PR.
- [ ] F044 spec: note that F047 replaced the (i) button and Settings footnotes.
- [ ] `CHANGELOG.md` entry.
- [ ] `docs/features/README.md` row verified against what was built, and F047 removed from its "Status" list.

## Verification
- [ ] On each page, in both languages, press "?" -> the panel shows that page's article; on Preferences it shows the topic list.
- [ ] At 1600px, open help on the Ledger -> the page narrows and nothing is covered; go to Budgets -> the panel stays open on the Budgets article.
- [ ] At 1280px -> the panel floats with no dimming and the uncovered part of the page still reacts to clicks.
- [ ] At 834px -> the page is dimmed; tap outside -> the panel closes. Follow an app link in an article -> the panel closes on the target page.
- [ ] At 390px, "?" is in the top bar on the Ledger and beside the title on Record snapshots -> both open full screen.
- [ ] With the panel docked, open New entry -> the dialog opens above the page, and closing it leaves the panel as it was.
- [ ] Keyboard only: open, read, follow a topic link, press Escape -> focus is back on "?".
- [ ] Read every article beside its page -> each step and figure it names exists.
- [ ] A commit changing only an article, in a PR -> the frontend and e2e jobs run.
- [ ] `scripts/verify.sh frontend e2e` all green.
