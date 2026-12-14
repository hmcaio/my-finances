# In-app help

Read when adding or changing a route, a help article or the help panel (F047, ADR 0040).

## Articles

- `frontend/src/help/content/<locale>/<topic>.md`, one per topic and locale, each loaded on demand (`help/articles.ts`).
- Shape, checked by `help/articles.test.ts`: a first paragraph saying what the page is for in a new user's words (no "versioned", "taxonomy" or "derived" left unexplained), no `#` title (the panel shows `help:topics.<id>`), then `## How to` and `## Good to know` (`## Como fazer`, `## Bom saber`); `basics` has its own headings. Both languages have the same number of `##`. Text and links only.
- `[text](#topic-id)` opens another article in the panel, `[text](/path)` goes to an app page and is shown with an arrow. Any other link renders as plain text.
- A control is named in _italics_ exactly as the app shows it in that language. No check covers this: read the article beside its page, in both languages.

## A new route

It needs a topic, or `help/topics.test.ts` fails: an entry in `help/topics.ts`, `help:topics.<id>` and an article in both locales, and its path in `e2e/help.spec.ts`. A `PageHeader` or `DetailHeader` page gets the "?" by itself; a page with its own header renders `components/help/HelpButton` beside its `h1` (`SettingsPage`).

## Panel

- `providers/help` holds what is open, `components/help/HelpPanel` shows it. `useHelp()` is `null` outside the signed-in shell, where `HelpButton` renders nothing.
- Below 600px it fills the screen, to 1199px it is a modal overlay, to 1535px it floats, and from 1536px it is docked (`useIsWide`): `Layout` pads the page by `HELP_PANEL_WIDTH`. Media queries and `useBreakpointBand` still see the window, so a docked page has 360px less than its breakpoint suggests.
- Sizes follow the mocks on touch too: the header buttons get the 44px target (F021) from an invisible `::after`, and the topic rows stay 36px.
- Retry cannot recover an article chunk that failed to download: Chromium keeps a failed `import()` until a reload, and jsdom tests do not show it. The error text says to reload.
- In a test, hold the "?" element before clicking it below 1200px: the modal panel hides the page from role queries.
