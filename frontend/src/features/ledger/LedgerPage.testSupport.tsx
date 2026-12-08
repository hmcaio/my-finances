import { screen, within } from '@testing-library/react'
import { Route, Routes, useLocation, type InitialEntry } from 'react-router-dom'
import { renderWithRouter } from '../../test/utils/testUtils'
import { LedgerPage } from './LedgerPage'

/** The seeded rows all fall in January 2026: pin the view to it instead of "this month". */
export const JANUARY = '/ledger?month=2026-01'

export function LocationProbe() {
  const { pathname, search } = useLocation()
  return <div data-testid="url">{`${pathname}${search}`}</div>
}

export function renderLedger(entry: InitialEntry = JANUARY) {
  return renderWithRouter(
    <>
      <Routes>
        <Route path="/ledger" element={<LedgerPage />} />
      </Routes>
      <LocationProbe />
    </>,
    { initialEntries: [entry] },
  )
}

export const url = () => screen.getByTestId('url').textContent

export async function findEntry(description: string) {
  const title = await screen.findByText(description)
  return within(title.closest('li') as HTMLElement)
}

export const summaryCard = () => screen.getByRole('group', { name: 'Summary of this period' })
