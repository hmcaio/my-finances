# F046 — Action Plan

**Depends on**: F044. See [ADR 0038](../../adr/0038-backend-computes-derived-figures.md).

Branch `feature/f046-investing-and-tracking-pages`. Backend first: the totals, the comparison and the fuel statistics must exist before the pages can draw them (ADR 0038). Independent of F045; whichever of the two lands second rebases onto the other's regenerated `schema.ts`.

## Phase 0 — Decision record
- [x] ADR 0038 and the PRD sections above are written with the F044-F046 specs; nothing more to record.

## Phase 1 — Backend: figures
- [x] Test first, `InvestmentValueSeriesQuery.total`: per-month sums of value and contributed across products; a product with no point in a month adds nothing; default range 6 months; invalid range rejected as by `series`.
- [x] Implement `total` and `TotalSeriesPoint`; `GET /api/investments/value-series/total`; controller test (`200`, `400`).
- [x] Test first, `FiiPortfolioQuery.portfolioWithTotals`: totals equal the rows' sums for OPEN, CLOSED and ALL; empty portfolio gives zeros; `portfolio` unchanged.
- [x] Implement it; `GET /api/fii/portfolio` returns `{ rows, totals }`; controller test.
- [x] Test first, `FiiAllocationComparisonQuery.compare`: keys from both sides; a planned-only segment has actual `0`; an actual-only ticker has planned `0`; difference rounded `HALF_UP` to one decimal; order by actual descending, then label.
- [x] Implement it; `GET /api/fii/allocation/comparison`; controller test (`200`, `400`).
- [x] Test first, `FuelStatsQuery` (fixed `Clock`): total-over-total km/L across the last three fills with a ratio; fewer fills use what exists; no ratio gives `null`; spend/km over 90 days; `lastFill` from the latest fill; year totals reset on January 1; unknown vehicle `404`.
- [x] Implement `FuelStatsQuery`; `GET /api/vehicles/{id}/fuel-stats`; controller test.
- [x] Regenerate `frontend/src/api/generated/schema.ts`.
- [x] `./gradlew spotlessApply` then `scripts/verify.sh backend` (Docker running).

## Phase 2 — Frontend: API layer
- [x] API modules, hooks, MSW handlers and fixtures for the four endpoints; existing FII portfolio consumers compile against `{ rows, totals }`.

## Phase 3 — Frontend: Investments and FII
- [x] Test first, `InvestmentsPage`: total and contributed from the latest total-series point; the value chart draws six months; no gain figure anywhere.
- [x] Implement the tile, `InvestmentValueChart`, the restyled sections.
- [x] Test first, `FiiPage`: four tiles from `totals` and the month's dividend total; tabs switch Holdings / Dividends / Allocation plan; `FiiAllocationComparison` draws one actual and one planned bar per row with the difference text from the API and a Segment / Ticker switch; no pie charts.
- [x] Implement the FII changes; remove the donut chart and slice builder if unused.

## Phase 4 — Frontend: Goals and Fuel
- [x] Test first, `GoalCard`: ring label, values, status chip On track / Short, the status line for reached-in-months and short-by cases, the band drawn from the projection's scenarios, a goal without a target date.
- [x] Implement `GoalCard` and the `GoalsPage` grid.
- [x] Test first, `FuelPage`: vehicle chips switch the tiles and chart; tiles show "—" for `null` stats; chart tabs switch series.
- [x] Implement `FuelStatsTiles`, tabs, the restyled table.

## Phase 5 — Frontend: Reports and Activity
- [x] Test first, `ReportsPage`: selecting cards (keyboard too, `aria-pressed`); only the selected reports' filters show; the bar counts the selection and names the download; Generate sends the same request as before.
- [x] Implement report cards and `GenerateBar`.
- [x] Test first, `ActivityPage`: entries grouped under day headers in the user's time zone; Update rows expand to their before → after list; paging keeps groups across a page boundary correct.
- [x] Implement the Activity changes.
- [x] i18n keys in `en` and `pt-BR`; e2e specs updated.
- [x] `scripts/verify.sh frontend e2e`.

## Phase 6 — Docs
- [x] `docs/features/README.md` row verified against what was built, and F046 removed from its "Status" list.
- [x] `CHANGELOG.md` entry under `[Unreleased]` (`docs/conventions/release.md`).

## Verification
- [x] Investments on the dev seed: the total equals the sum of the products' latest snapshot values; the chart shows six months of value and contributed.
- [x] FII: tiles match the holdings table; dividends this month match the Dividends tab for the month; the bars and differences match the allocation plan; switching to Ticker lists tickers.
- [x] Goals: each card's line matches the goal detail page; a reached goal shows On track.
- [x] Fuel: add a fill-up: last price and spent this year change; a new vehicle with one fill shows "—" for km/L.
- [x] Reports: select three reports: one ZIP downloads with the same files as before; select one: one file. (FII portfolio and Budgets produce CSV and PDF, so each alone is still a ZIP.)
- [x] Activity: edit a budget cap: today's group shows an Update row whose expanded diff reads old → new cap.
- [x] Desktop, tablet and phone widths in dark mode: pages match `mocks/*-desktop.png`, `*-tablet.png`, `*-mobile.png`; Investments in light mode matches F044's `mocks/investments-light-*.png`. (Compared; layouts match, with differences in detail: no "+ Add product" or latest-snapshot line on Investments, Accounts/Products tabs, the existing donut palette, and existing controls kept where the mocks draw pills or leave them out.)
- [x] `scripts/verify.sh backend frontend e2e` (Docker running) all green.
