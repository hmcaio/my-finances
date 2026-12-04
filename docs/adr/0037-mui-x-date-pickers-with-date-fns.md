# 0037. Date and month fields are MUI X date pickers over date-fns

Status: Accepted
Date: 2026-12-04

## Context
Every date and month field was a native `<input type="date">` / `type="month"`. Its look, date order and month names belong to the browser: Chromium follows `<html lang>`, Firefox and Safari follow the OS locale, so the language toggle ([ADR 0027](0027-frontend-i18n-react-i18next.md)) did not reach those fields everywhere. Replacing them needs a picker component and a date library, neither of which the frontend had ([#326](https://github.com/hmcaio/my-finances/issues/326)).

## Decision
- **`@mui/x-date-pickers`** (the MIT package) for the fields: it follows the Material UI theme (dark mode, touch targets) and is controlled by the app's own locale.
- **`date-fns`** through `AdapterDateFns`, with its `en-US` and `pt-BR` locales: tree-shakeable and no global plugin setup. `dayjs` needs plugins registered globally; `luxon` and `moment` are larger.
- **One `LocalizationProvider`**, inside `LocaleProvider` (`providers/locale/PickerLocalization.tsx`), so a language toggle changes date order, month names and picker labels at once.
- **Strings stay the interface.** `components/inputs/DateField` and `MonthPicker` take and return `YYYY-MM-DD` / `YYYY-MM` (`''` for none). A `Date` exists only inside them, built and read in local time, so no time zone can move a calendar day. The API contract does not change.
- **Feature code does not use the MUI X pickers or `date-fns` directly**; the wrappers own the conversion.
- **Not Temporal**: the pickers have no Temporal adapter, and Safari does not ship it.

## Consequences
- The fields look and behave the same in every browser, and the parts of a date are one tab stop (PRD §9 had deferred this).
- Two new runtime dependencies: the provider and its adapter load with the app, the pickers in a shared lazy chunk. The onboarding page, whose form has a date field, became lazy so that stays true.
- `@mui/x-date-pickers` has its own version line and major releases; bump it with the MUI major, not blindly.
- Behaviour the native input provided is now the wrappers' job: `''` while empty, half typed or invalid, and also for a year outside 1900-2099.
- A picker field is not an `<input>`: it is a labelled `group` of one `spinbutton` per date part, so tests query it through `src/test/utils/pickers.ts`.
- Touch devices get the pickers' dialog variant and desktops the popover (`pointer: fine`), in place of the OS picker. Calendar days and months keep MUI's 36px height; the field's buttons get the 44px touch target.
