# Redesign mocks (F044-F046)

Static HTML mocks of the UI redesign; each feature keeps its pages in its own `mocks/` folder, rendered to PNG at 1440px (`-desktop`), 834px (`-tablet`) and 390px (`-mobile`) wide. This folder holds what they share: `mocks.css` (palette, cards, rows), `shell.js` (draws the sidebar, rail or tab bar around a page's `<main>`) and the Inter and Manrope Latin subsets with their OFL licences.

- Open a mock in a browser and resize it to see the three navigation shapes.
- Dark mode is the default; add `?theme=light` to the URL for light mode. F044's `mocks/` holds the light renders of the Dashboard and Investments pages.
- The mocks are a picture of the target, not an implementation: the app builds the same layouts with MUI and the F044 theme. Figures in them are sample data that add up, so they can be checked against the specs.
- The design started on a canvas; where it and these mocks differ, the mocks win.
