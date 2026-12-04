import type { ReactElement } from 'react'
import { screen, waitFor, within, type RenderResult } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect } from 'vitest'
import { MemoryRouter, type InitialEntry } from 'react-router-dom'
import { renderWithQueryClient } from './renderWithQueryClient'

/**
 * Finds the `<tr>` containing the given text and scopes queries to it - the shape every list
 * page's row-level assertions and interactions share. Defaults to searching the whole document;
 * pass a `within(...)`-scoped table (e.g. `settingsTable()`) when the same text could also
 * appear elsewhere on the page (see `BudgetsPage.test.tsx`, `RecurringTemplatesPage.test.tsx`).
 */
export async function findRow(
  name: string,
  scope: Pick<typeof screen, 'findByText'> = screen,
): Promise<ReturnType<typeof within>> {
  const cell = await scope.findByText(name)
  return within(cell.closest('tr') as HTMLElement)
}

/**
 * Opens a MUI Select combobox by its accessible name and picks the named option. Defaults to
 * the whole screen; pass a `within(...)`-scoped container (a form, a dialog) when more than one
 * combobox with that name can render at once.
 */
export async function selectOption(
  user: ReturnType<typeof userEvent.setup>,
  comboboxName: string,
  optionName: string,
  scope: Pick<typeof screen, 'getByRole'> = screen,
): Promise<void> {
  await user.click(scope.getByRole('combobox', { name: comboboxName }))
  await user.click(await screen.findByRole('option', { name: optionName }))
}

/** {@link selectOption} for a multi-select, whose menu stays open: toggles each option, then closes it. */
export async function toggleOptions(
  user: ReturnType<typeof userEvent.setup>,
  comboboxName: string,
  ...optionNames: string[]
): Promise<void> {
  await user.click(screen.getByRole('combobox', { name: comboboxName }))
  for (const name of optionNames) {
    await user.click(await screen.findByRole('option', { name }))
  }
  await user.keyboard('{Escape}')
  await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument())
}

/**
 * Renders `ui` inside a `MemoryRouter` (and a fresh `QueryClient`, see `renderWithQueryClient`), for a page/component that calls router hooks or renders
 * a `Link` outside of `App`'s own `BrowserRouter`. Pass `initialEntries` for a page that reads
 * its route params (e.g. `AccountDetailPage`'s `:id`) - a plain path string, or `{ pathname,
 * state }` to simulate arriving via `navigate(path, { state })` (F024's Fuel-page-to-Transactions
 * hand-off).
 */
export function renderWithRouter(
  ui: ReactElement,
  options?: { initialEntries?: InitialEntry[] },
): RenderResult {
  return renderWithQueryClient(
    <MemoryRouter initialEntries={options?.initialEntries}>{ui}</MemoryRouter>,
  )
}
