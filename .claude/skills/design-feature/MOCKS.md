# Mocks

Static HTML pictures of a feature's pages, rendered to PNG. Where they live, the shared CSS and shell, and the widths: [`docs/features/_mocks/README.md`](../../../docs/features/_mocks/README.md).

## Design source

The spec names its design source as files in the repo: the feature's `mocks/`, plus any logo or asset files. The repo is public, so a design that started somewhere else (a canvas, a Figma file, an artifact link) is exported into the repo as PNG and cited from there. The external link stays out of every committed file and commit message.

## Rendering

Use Playwright from `frontend/node_modules/playwright`, at 1440, 834 and 390 px wide (`-desktop`, `-tablet`, `-mobile`), plus `?theme=light` where the spec asks for light renders. Resize the viewport to the page's content height and screenshot with `fullPage: false`. A `fullPage: true` capture cuts the sidebar at the first viewport's height and leaves the sticky tab bar in mid-page. A render is done when the page threw no error, no request failed and nothing overflows horizontally.

## Checking against the source

Before the user sees a mock, put its render beside the source board and go through the board element by element: every card, control, chart (axes, labels, divider lines), filter and its position, header and its placement inside or outside a card. The check is done when each element is in the mock, or appears in your message to the user as a deliberate change with its reason.

## Shared files

`mocks.css` class names are global across every feature's mocks, so a rule added for one page can restyle another (a new `.strip` once broke the Recurring month strip). After any edit to `_mocks/mocks.css` or `_mocks/shell.js`, re-render every mock of every feature and view each PNG. Done when every PNG has been viewed. Before the PR, re-render everything: if `git status` shows no PNG change, the committed renders are current.
