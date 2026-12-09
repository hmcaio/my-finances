# 0040. In-app help is Markdown articles in the frontend, shown in a side panel

Status: Accepted
Date: 2026-12-09

## Context
Each page explains itself with an (i) button that opens a popover holding one paragraph (`PageHeader`'s `info`, issue #324); three Settings tabs use a footnote instead (F044). One paragraph cannot say how to do a task or why a figure behaves as it does (versioned budgets, snapshot-only investment values, recurring catch-up), and the texts drift from the app because nothing ties them to it.

The app needs a user manual that is read where the question arises, in both languages ([ADR 0027](0027-frontend-i18n-react-i18next.md)), without a server or a second site to keep running (PRD §7.3).

## Decision
- **Articles are Markdown files in the frontend**, one per topic and language: `frontend/src/help/content/<locale>/<topic>.md`. Short UI strings of the help (button, panel, topic titles) stay in the translation files; article bodies do not. This is the one exception to ADR 0027's translation-file rule.
- **One panel on every page replaces the (i) button and its popover.** A "?" button beside the page's visible name opens the article of the current page. The panel is docked, floating, overlaid or full screen depending on the window width.
- **`react-markdown` renders the articles** into React elements. Articles use text, lists, headings and links only: no images and no raw HTML.
- **Every page has an article in both languages**, and a test enforces it, along with matching section counts and links that resolve.
- **A user-visible change updates the article it affects in the same PR**, like its `CHANGELOG.md` entry.
- **Article files are code, not documentation, to CI**: a change under `frontend/src/` runs the tests and builds the images even when it only touches `.md` files (amends [ADR 0032](0032-github-flow-main-only.md)'s docs-only rule).

## Alternatives considered
- **A `/help` page**, keeping the (i) with a "Read more" link. Cheaper, but reading it means leaving the page the question is about.
- **A guided tour** over the controls. It shows where to click rather than how the app behaves, and breaks on every layout change.
- **Article text in the translation JSON.** The existing parity test would cover it, but paragraphs and lists in JSON strings are painful to write and review.
- **Articles as TSX components.** No new dependency, but every text edit is a code edit and each language duplicates the markup.
- **A separate documentation site.** A second thing to build, deploy and translate, unreachable when the app runs on a private network without it.

## Consequences
- A new frontend dependency, loaded only when the panel first opens.
- A new page costs two articles, and the coverage test fails until they exist.
- Translation parity for articles is checked by structure (files, sections, links), not by key: a paragraph can still be missing in one language.
- Open dialogs cover the panel: help for a form inside a dialog is its field hints.
