# F046 — Investing and Tracking Pages Redesign

## Summary
The third slice of the UI redesign (F044-F046): Investments, FII portfolio, Goals, Fuel, Reports and Activity, rebuilt on F044's theme and shell. Investments gets a total value tile and a value-over-time chart; the FII page replaces its four pies with totals and actual-vs-planned bars and puts holdings, dividends and the allocation plan in tabs; goals become cards with a progress ring and a projection band; Fuel gets per-vehicle statistics tiles and its charts become tabs; Reports become selectable cards with a Generate bar that stays in view; Activity becomes a timeline grouped by day.

New figures come from the backend ([ADR 0038](../../adr/0038-backend-computes-derived-figures.md)): the investment value series summed over products, FII portfolio totals, the FII actual-minus-planned difference (today computed in `FiiAllocationComparison`) and fuel statistics. Implements PRD §6.6, §6.9, §6.11, §6.13, §6.17 (updated with the F044-F046 specs). Design source: the mocks in [`mocks/`](mocks/).

Product surface: three new endpoints, one breaking response change (for this frontend only), one added response field, six redesigned pages. No migration.

## Scope
- Backend: `GET /api/investments/value-series/total`; `GET /api/fii/portfolio` as `{ rows, totals }`; `GET /api/fii/allocation/comparison`; `GET /api/vehicles/{id}/fuel-stats`; `needsSnapshot` on each snapshot-sheet row. No migration.
- Frontend: `InvestmentsPage`, `FiiPage`, `GoalsPage`, `FuelPage`, `ReportsPage`, `ActivityPage`; API types, MSW handlers and fixtures, i18n (en, pt-BR), unit and e2e tests.
- Docs: PRD sections above (written with the F044-F046 specs), `docs/features/README.md`.
- Out of scope: see [Non-goals](#non-goals).

## Decisions
See ADR 0038 for why every figure comes from the backend. Implementation-level decisions not already in the ADR:

| Decision | Why |
|---|---|
| Investments: a "Total value" tile with "Contributed" under it, read from the latest point of `GET /api/investments/value-series/total` (`[{ month, value, contributed, contributedToDate }]`, the per-product series of `InvestmentValueSeriesQuery` summed per month in `BigDecimal`; `value` is `null` while no product has one; `to` defaults to the current month and `from` to five months before it; same range check). `contributed` is the month's net contributions, as in the per-product series; `contributedToDate` is the running total, and is what "Contributed" means on this page (GLOSSARY, the mock). A "Value over time" chart draws `value` and `contributedToDate` for the last 6 months. The allocation chart (one card with a Category / Sub-category / Account switch) and the products list stay, restyled; the Accounts / Products tabs and their URL state stay (PRD §6.6). No gain or return figure. | Summing the per-product series in the browser would break ADR 0038; one more endpoint beside the existing one reuses its query. Returns are a PRD §3 non-goal, so the tile shows value and contributed side by side and nothing subtracted. |
| Products list "Needs snapshot": `GET /api/investment-snapshot-sheet` rows gain `needsSnapshot` (`InvestmentSnapshotFreshnessQuery`, as of today), and the list shows each open holding's account, latest value and a date chip, with "Needs snapshot" in the chip's text when flagged. | The list already reads the sheet; no other read carries the flag per holding without one request per product. The freshness query now resolves holdings in one read. |
| FII portfolio: `GET /api/fii/portfolio?status&month` returns `{ rows, totals: { currentValue, contributed, cotasHeld } }`, totals over the returned rows. The page shows four tiles: Current value, Contributed, Cotas held (from `totals`) and Dividends this month (from the existing `GET /api/fii/dividends/totals?groupBy=MONTH` for the month). | ADR 0038's list-gains-totals shape; the dividend total already exists. |
| FII actual vs planned: `GET /api/fii/allocation/comparison?groupBy=SEGMENT\|TICKER&month` → `[{ key, label, segmentId, actualPercent, plannedPercent, differencePoints }]`, one row per key present in either the actual or the planned allocation; a missing side counts as `0` (today's rule in `FiiAllocationComparison`); `differencePoints = actualPercent - plannedPercent`, `HALF_UP` to one decimal. The page draws two bars per row (actual, planned) and the difference as text ("+13.5 pp"), with a Segment / Ticker switch. It replaces the four pies (and the phone donut). | The difference is a derived figure computed in the frontend today (`FiiAllocationComparison.tsx`, `difference()`), the second breach ADR 0038 lists. Paired bars compare two shares more accurately than two pies. |
| FII page tabs: Holdings (the portfolio table with its status filter, which the tiles follow; opens first), Dividends (`DividendHistorySection`), Allocation plan (`AllocationPlanEditor`). The month navigator and "Register dividend" stay in the header. | One page section at a time on phones; the three were stacked before. |
| Goals: one card per goal with a progress ring (`progressPercent`), "By {month year}" or "No target date", allocated value ("Have"), target amount and planned monthly contribution, a status chip ("Short" when the goal is dated, not `targetReached` and `projectedShortfall` is above zero; else "On track", so a surplus and a dateless goal are on track; no chip on a dateless goal not reached within 50 years) and the one status line of `GoalStatusLine`, the same text as the goal page and the dashboard. The "Target reached" badge, edit and delete, and "Show on dashboard" stay (PRD §6.17). A small projection band per card draws the pessimistic-to-optimistic scenario points from `GET /api/goals/{id}/projection`, one request per visible goal. An archived goal gets no chip, line or band. | Every figure is already in the goal and projection responses (F039, F041); the band is chart geometry. One projection request per goal was accepted in the design review (a handful of goals). The backend sends a surplus as a negative `projectedShortfall`, so "no shortfall" cannot mean `null` alone. |
| Fuel: per vehicle, four tiles from `GET /api/vehicles/{id}/fuel-stats`: Km per litre over the last 3 fill-ups, Spend per km over the last 90 days, Last price per litre (with fuel type and date), Spent this year (with the fill-up count). Then the existing time series chart with tabs Km/L, Spend/km, Price/L, then the fill-ups table. A vehicle switcher (chips) in the header. | Statistics a driver checks most, computed where the per-fill ratios already are (`FuelRatiosQuery`). Tabs replace three stacked charts. |
| `fuel-stats` rules: `avgKmPerLiterLast3Fills` = km driven over litres across the three latest fill-ups that have a km/L ratio (total over total, not a mean of ratios), `null` with fewer than one such fill; `spendPerKmLast90Days` = amount over km across fills in the last 90 days (today included) that have a ratio, `null` when none; `lastFill` = `{ date, fuelType, pricePerLiter }` of the latest fill, `null` when none; `spentThisYear` and `fillUpsThisYear` over the calendar year of `today` (`Clock`). Scale: ratios to 2 decimals `HALF_UP`, money to 2; `pricePerLiter` is passed through as recorded (3 decimals, like the fill-ups table). | Total over total weights each fill by its litres, which a mean of ratios does not. `null` keeps "no data" apart from `0` (ADR 0038). |
| Reports: one selectable card per report (name, one-line description, formats) instead of checkboxes; under the cards, only the filters the selected reports use; a bar fixed to the bottom of the content area showing "{n} reports selected · downloads {filename}" and Generate. Requests and file names unchanged. | Cards show what each report contains before picking it; irrelevant filters were noise. The bar keeps the action in reach on a long page. |
| Activity: entries of the loaded page grouped by day, each day its own card with its header above it ("Today · Sunday, December 6"), each row with time, an action chip (Create, Update, Delete, Generated), entity type, label and origin (You / App); an Update row expands to its field-level before → after list. Filters (period, entity type, action, origin) as today, restyled. Paging unchanged. | Day groups make a busy log scannable. The diff is already in each entry (F025); grouping loaded rows by date is not a derived figure. |

## Backend

### Application
- `application/investmentreport/InvestmentValueSeriesQuery.java`: new `List<TotalSeriesPoint> total(YearMonth from, YearMonth to)` summing `series(from, to, null)` per month; record `TotalSeriesPoint(YearMonth month, BigDecimal value, BigDecimal contributed, BigDecimal contributedToDate)`.
- `application/investmentreport/FiiPortfolioQuery.java`: new `FiiPortfolio portfolioWithTotals(InvestmentProductStatus status, LocalDate asOf)` → `FiiPortfolio(List<FiiPortfolioRow> rows, FiiPortfolioTotals totals)`. `portfolio(...)` keeps its signature, since `application/report/FiiPortfolioReportGenerator` reads it.
- `application/investmentreport/FiiAllocationComparisonQuery.java` (new): `List<FiiAllocationComparisonRow> compare(FiiAllocationGroupBy groupBy, YearMonth month)` from two `FiiAllocationQuery.allocation` calls (ACTUAL and PLANNED); record `FiiAllocationComparisonRow(UUID key, String label, UUID segmentId, BigDecimal actualPercent, BigDecimal plannedPercent, BigDecimal differencePoints)`; rows ordered by `actualPercent` descending, then label.
- `application/transaction/FuelStatsQuery.java` (new): `FuelStats statsFor(UUID vehicleId)` using `TransactionService.findFuelHistory` and `FuelRatiosQuery.ratiosFor`; record `FuelStats(BigDecimal avgKmPerLiterLast3Fills, BigDecimal spendPerKmLast90Days, LastFill lastFill, BigDecimal spentThisYear, int fillUpsThisYear)`. Unknown vehicle → existing `404` exception.
- `application/investmentsnapshot/OpenHoldingSnapshotSheetQuery.java`: rows carry `needsSnapshot`; `InvestmentSnapshotFreshnessQuery` loads holdings once instead of once per trade line (`StatementCount` test).
- All reads; no audit entry.

### API
- `GET /api/investments/value-series/total?from&to`: `200` `[{ month, value, contributed, contributedToDate }]`; `400` as the existing series endpoint for an invalid range.
- `GET /api/fii/portfolio?status&month`: response becomes `{ rows, totals: { currentValue, contributed, cotasHeld } }`. Breaking; the only consumer is this frontend, changed in the same PR.
- `GET /api/fii/allocation/comparison?groupBy&month`: `200` list as above; `400` for a missing or unknown `groupBy`. Declared in `FiiAllocationController`.
- `GET /api/vehicles/{id}/fuel-stats`: `200` `FuelStatsResponse`; `404` for an unknown vehicle.
- Regenerate `frontend/src/api/generated/schema.ts` (`npm run generate-api-types -- --offline`).

## Frontend
- `src/api/investments/`: `getInvestmentValueTotalSeries`, `useInvestmentValueTotalSeries`; FII portfolio's new shape; `getFiiAllocationComparison`, `useFiiAllocationComparison`. `src/api/vehicles/`: `getFuelStats`, `useFuelStats`. MSW handlers and fixtures (a vehicle with no fills, one with two fills, a comparison with a planned-only segment).
- `src/features/investments/overview/InvestmentsPage.tsx`: `components/InvestmentTotalTile.tsx` (on `components/display/StatTile.tsx`, taken out of the dashboard's tiles), `components/InvestmentAllocationCard.tsx` and `components/InvestmentValueChart.tsx` (all new); `InvestmentProductsOverviewSection` restyled (filters on the card's title row, snapshot freshness chip, "Needs snapshot" as text).
- `src/features/investments/fii/FiiPage.tsx`: tiles, tabs; `FiiAllocationComparison.tsx` rewritten to draw paired bars from the comparison endpoint (its `difference()` goes); `FiiNestedAllocationDonutChart.tsx` and `fiiAllocationSlices.ts` removed, with the client and mock of `GET /api/fii/allocation`, which no page reads any more (the endpoint stays).
- `src/features/goals/GoalsPage.tsx` and `components/GoalCard.tsx` (new; `components/GoalRing.tsx`, shared with the dashboard's goals card; `components/GoalProjectionBand.tsx` on `lib/projectionBand.ts`; status line reusing `GoalStatusLine`).
- `src/features/fuel/FuelPage.tsx`: vehicle chips, `FuelStatsTiles.tsx` (new), `FuelTrendsCard.tsx` (new: `FuelTimeSeriesChart.tsx` behind tabs, filling the card), the fill-ups table restyled; the header button reads "Add fill-up". The chart's dates are short and only those with room are labelled; `components/table/ResponsiveTable.tsx`'s phone card lets a long label wrap before its value. `components/display/FilterChipButton.tsx` is taken out of the ledger's type chips.
- `src/features/reports/ReportsPage.tsx`: `components/ReportCard.tsx` (new, a toggle button), filters per selection, `components/GenerateBar.tsx` (new, `position: sticky` at the bottom of the content area, above the phone tab bar; the attempt's error or success sits with it). `api/reports/reports.ts` gives each report its description and formats and `expectedReportFileName`, which mirrors the rule of `ReportService` (one file as it is, else a ZIP) so the bar can name the download.
- `src/features/activity/ActivityPage.tsx`, `components/ActivityDayCard.tsx` (new), `components/ActivityEntryRow.tsx` (one list item at every size, no table), `components/ActivityFilterBar.tsx`: day groups, chips, expandable diff. The header omits the year for a day of the current year. Every entry still expands (PRD §6.12), collapsed until asked; origins read "You" and "App", and Close, Reopen and Stopped have chips too.
- i18n in `en` and `pt-BR`: `investments.total.*`, `investments.valueChart.*`, `fii.tiles.*`, `fii.tabs.*`, `fii.comparison.*`, `goals.card.*`, `fuel.stats.*`, `fuel.tabs.*`, `reports.generateBar.*`, `activity.day.*`. Locale parity test covers them.
- e2e: `investments.spec.ts`, `fii.spec.ts`, `goals.spec.ts`, `reports.spec.ts`, `activity.spec.ts` updated and `fuel.spec.ts` new; geometry-only checks per viewport project (ADR 0019).

## Docs
- `docs/PRD.md` §6.6, §6.9, §6.11, §6.13, §6.17 (written with the F044-F046 specs).
- `docs/features/README.md`: row and "Status" list.
- CHANGELOG: entry ships with the implementing PR (root CLAUDE.md).

## Non-goals
- Gain, return or performance figures on Investments or FII: PRD §3.
- Investment product detail, goal detail and the snapshot sheet: F044's theme and shell only.
- Pagination or new filters on Activity.
- New reports or report formats.
- A fuel statistic comparing against earlier periods ("▲ 0.6 vs last 3 fills" in an early draft): dropped, the tile shows the value only.

## Open questions
- Whether the FII comparison rows should also come back for the Segment switch's per-ticker drill-down, or the switch alone is enough; the switch alone in the FII mock.

## Dependencies
F044 (theme, shell), F023 (Investments page, allocation charts), F026 (FII page, allocation, plan, dividends), F039 / F041 (goals, projections), F024 (fuel, `FuelRatiosQuery`), F030 (Reports), F025 (audit log, Activity page). ADR 0038. Touches without changing behaviour: Reports (`FiiPortfolioReportGenerator` keeps calling `portfolio`).
