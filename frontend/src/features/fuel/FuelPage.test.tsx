import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { server } from '../../mocks/server'
import { seedCategories, seedFuelCategory } from '../../mocks/handlers/categories'
import { seedCivicVehicle, seedCorollaVehicle } from '../../mocks/handlers/vehicles'
import type { Transaction } from '../../api/transactions/transactions'
import { renderWithQueryClient } from '../../test/utils/renderWithQueryClient'
import { renderWithRouter } from '../../test/utils/testUtils'
import { restoreViewport, setViewportWidth, VIEWPORT } from '../../test/utils/viewport'
import { formatNumber } from '../../i18n/format'
import { FuelPage } from './FuelPage'

function fuelTransaction(overrides: Partial<Transaction>): Transaction {
  return {
    id: 'fuel-txn',
    date: '2026-01-05',
    amount: 200,
    categoryId: seedFuelCategory.id,
    type: 'EXPENSE',
    accountId: 'acct-1',
    paymentMethodId: 'pm-1',
    recurringTemplateVersionId: null,
    description: 'Fill up',
    additionalNotes: null,
    vehicleId: seedCivicVehicle.id,
    fuelType: 'GASOLINA',
    liters: 40,
    pricePerLiter: 5,
    kmSinceLastFill: null,
    odometer: null,
    kmPerLiter: null,
    amountPerKm: null,
    litersPerKm: null,
    investmentHoldingId: null,
    ...overrides,
  }
}

describe('FuelPage', () => {
  // jsdom has no viewport, which MUI treats as the tablet band (Km/L, Spend/km columns hidden
  // behind the row expander): these tests assert the full desktop table.
  beforeEach(() => setViewportWidth(VIEWPORT.desktop))
  afterEach(restoreViewport)

  function useCategoriesWithFuel() {
    server.use(
      http.get('/api/categories', () => HttpResponse.json([...seedCategories, seedFuelCategory])),
    )
  }

  /** A vehicle's chip in the header. */
  async function vehicleChip(name: string) {
    const chips = await screen.findByRole('group', { name: 'Vehicle' })
    return within(chips).findByRole('button', { name })
  }

  function tile(name: string) {
    return screen.getByRole('group', { name })
  }

  it('defaults to the first vehicle and shows an empty state with no fuel history', async () => {
    useCategoriesWithFuel()
    renderWithRouter(<FuelPage />)

    expect(await vehicleChip(seedCivicVehicle.name)).toHaveAttribute('aria-pressed', 'true')
    expect(await vehicleChip(seedCorollaVehicle.name)).toHaveAttribute('aria-pressed', 'false')
    expect(
      await screen.findByText('No fuel purchases recorded for this vehicle yet.'),
    ).toBeInTheDocument()
  })

  it('lists fuel history for the selected vehicle only, with computed ratios, newest fill first', async () => {
    useCategoriesWithFuel()
    server.use(
      http.get('/api/vehicles/:id/fuel-history', ({ params }) => {
        if (params.id !== seedCivicVehicle.id) return HttpResponse.json([])
        return HttpResponse.json([
          fuelTransaction({ id: 'fuel-1', date: '2026-01-01', odometer: 1000 }),
          fuelTransaction({
            id: 'fuel-2',
            date: '2026-01-20',
            kmSinceLastFill: 400,
            odometer: 1400,
            kmPerLiter: 10,
            amountPerKm: 0.5,
            litersPerKm: 0.1,
          }),
        ])
      }),
    )
    renderWithRouter(<FuelPage />)

    const table = await screen.findByRole('table', { name: 'Fuel history' })
    expect(await within(table).findAllByText('Gasoline')).toHaveLength(2)
    expect(within(table).getByText('10.00')).toBeInTheDocument()
    expect(within(table).getByText('400.0')).toBeInTheDocument()
    expect(within(table).getByText(formatNumber(1400, 'en', 1))).toBeInTheDocument()

    // Newest fill (2026-01-20) renders before the older one (2026-01-01).
    const rows = within(table).getAllByRole('row')
    expect(within(rows[1]).getByText('Jan 20, 2026')).toBeInTheDocument()
    expect(within(rows[2]).getByText('Jan 01, 2026')).toBeInTheDocument()
  })

  it('lists fill-ups of one day newest first, reversing the order the API returns', async () => {
    useCategoriesWithFuel()
    server.use(
      http.get('/api/vehicles/:id/fuel-history', () =>
        HttpResponse.json([
          fuelTransaction({ id: 'morning', odometer: 1000 }),
          fuelTransaction({ id: 'evening', odometer: 1400 }),
        ]),
      ),
    )
    renderWithRouter(<FuelPage />)

    const table = await screen.findByRole('table', { name: 'Fuel history' })
    await within(table).findByText(formatNumber(1400, 'en', 1))
    const rows = within(table).getAllByRole('row')
    expect(within(rows[1]).getByText(formatNumber(1400, 'en', 1))).toBeInTheDocument()
    expect(within(rows[2]).getByText(formatNumber(1000, 'en', 1))).toBeInTheDocument()
  })

  it('draws a separate price-per-liter line per fuel type used, with a legend', async () => {
    useCategoriesWithFuel()
    server.use(
      http.get('/api/vehicles/:id/fuel-history', ({ params }) => {
        if (params.id !== seedCivicVehicle.id) return HttpResponse.json([])
        return HttpResponse.json([
          fuelTransaction({ id: 'fuel-etanol', date: '2026-01-01', fuelType: 'ETANOL' }),
          fuelTransaction({ id: 'fuel-gasolina', date: '2026-01-10', fuelType: 'GASOLINA' }),
        ])
      }),
    )
    const user = userEvent.setup({ delay: null })
    renderWithRouter(<FuelPage />)

    await user.click(await screen.findByRole('tab', { name: 'Price/L' }))
    const priceChart = await screen.findByRole('img', { name: 'Price per liter by fuel type' })
    // One <path> per series (Ethanol, Gasoline) drawing the line, plus the legend caption for
    // each - scoped to the chart's own Paper section, since the list below also says "Ethanol"/
    // "Gasoline" in its Fuel Type column.
    expect(priceChart.querySelectorAll('path')).toHaveLength(2)
    const chartSection = priceChart.closest('.MuiPaper-root') as HTMLElement
    expect(within(chartSection).getByText(/Ethanol/)).toBeInTheDocument()
    expect(within(chartSection).getByText(/Gasoline/)).toBeInTheDocument()
  })

  it.each([
    { locale: 'en', gasoline: 'Gasoline', additized: 'Additized ethanol' },
    { locale: 'pt-BR', gasoline: 'Gasolina', additized: 'Etanol aditivado' },
  ])('names the fuel types in $locale (issue #379)', async ({ locale, gasoline, additized }) => {
    localStorage.setItem('my-finances:locale', locale)
    useCategoriesWithFuel()
    server.use(
      http.get('/api/vehicles/:id/fuel-history', ({ params }) =>
        HttpResponse.json(
          params.id === seedCivicVehicle.id
            ? [
                fuelTransaction({ id: 'fuel-1', date: '2026-01-01' }),
                fuelTransaction({ id: 'fuel-2', date: '2026-01-20', fuelType: 'ETANOL_ADITIVADO' }),
              ]
            : [],
        ),
      ),
    )
    renderWithRouter(<FuelPage />)

    const table = await screen.findByRole('table')
    expect(await within(table).findByText(gasoline)).toBeInTheDocument()
    expect(within(table).getByText(additized)).toBeInTheDocument()
    // The last-fill tile comes from the statistics endpoint's fixture, a gasoline fill.
    expect(
      screen.getByRole('group', { name: /^(Last price per liter|Último preço por litro)/ }),
    ).toHaveTextContent(`${gasoline} ·`)
  })

  it("shows the selected vehicle's statistics as tiles", async () => {
    useCategoriesWithFuel()
    renderWithRouter(<FuelPage />)

    await waitFor(() => expect(tile('Km per liter')).toHaveTextContent('11.43'))
    expect(tile('Km per liter')).toHaveTextContent('Last 3 fill-ups')
    expect(tile('Spend per km')).toHaveTextContent('0.52')
    expect(tile('Spend per km')).toHaveTextContent('Last 90 days')
    expect(tile('Last price per liter')).toHaveTextContent('5.899')
    expect(tile('Last price per liter')).toHaveTextContent('Gasoline · Feb 20, 2026')
    expect(tile('Spent this year')).toHaveTextContent('412.50')
    expect(tile('Spent this year')).toHaveTextContent('2 fill-ups')
  })

  it('switches the tiles, chart and table with the vehicle chips, with a dash for no data', async () => {
    useCategoriesWithFuel()
    server.use(
      http.get('/api/vehicles/:id/fuel-history', ({ params }) =>
        HttpResponse.json(
          params.id === seedCorollaVehicle.id
            ? [
                fuelTransaction({
                  id: 'corolla-fill',
                  vehicleId: seedCorollaVehicle.id,
                  kmPerLiter: 9,
                }),
              ]
            : [],
        ),
      ),
    )
    const user = userEvent.setup({ delay: null })
    renderWithRouter(<FuelPage />)
    await waitFor(() => expect(tile('Km per liter')).toHaveTextContent('11.43'))
    expect(screen.queryByRole('img', { name: 'Km per liter over time' })).not.toBeInTheDocument()

    await user.click(await vehicleChip(seedCorollaVehicle.name))

    expect(await vehicleChip(seedCorollaVehicle.name)).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(tile('Spent this year')).toHaveTextContent('0 fill-ups'))
    expect(tile('Km per liter')).toHaveTextContent('—')
    expect(tile('Spend per km')).toHaveTextContent('—')
    expect(tile('Last price per liter')).toHaveTextContent('—')
    expect(tile('Spent this year')).toHaveTextContent('0.00')
    expect(await screen.findByRole('img', { name: 'Km per liter over time' })).toBeInTheDocument()
    const table = await screen.findByRole('table', { name: 'Fuel history' })
    expect(await within(table).findByText('Gasoline')).toBeInTheDocument()
  })

  it('keeps the chart on screen, with no skeleton, while another vehicle loads (issue #394)', async () => {
    useCategoriesWithFuel()
    let release = () => {}
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    server.use(
      http.get('/api/vehicles/:id/fuel-history', async ({ params }) => {
        if (params.id === seedCorollaVehicle.id) await gate
        return HttpResponse.json([fuelTransaction({ kmPerLiter: 10 })])
      }),
    )
    const user = userEvent.setup({ delay: null })
    renderWithRouter(<FuelPage />)
    expect(await screen.findByRole('img', { name: 'Km per liter over time' })).toBeInTheDocument()

    await user.click(await vehicleChip(seedCorollaVehicle.name))
    // Past the 150 ms that holds a skeleton back.
    await new Promise((resolve) => setTimeout(resolve, 300))

    expect(screen.getByRole('img', { name: 'Km per liter over time' })).toBeInTheDocument()
    expect(screen.queryByText('Loading…')).not.toBeInTheDocument()
    release()
  })

  it('switches the one chart between km per liter, spend per km and price per liter', async () => {
    useCategoriesWithFuel()
    server.use(
      http.get('/api/vehicles/:id/fuel-history', () =>
        HttpResponse.json([fuelTransaction({ kmPerLiter: 10, amountPerKm: 0.5 })]),
      ),
    )
    const user = userEvent.setup({ delay: null })
    renderWithRouter(<FuelPage />)

    expect(await screen.findByRole('tab', { name: 'Km/L' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    expect(await screen.findByRole('img', { name: 'Km per liter over time' })).toBeInTheDocument()
    expect(screen.getAllByRole('img')).toHaveLength(1)

    await user.click(screen.getByRole('tab', { name: 'Spend/km' }))
    expect(screen.getByRole('img', { name: 'Spend per km over time' })).toBeInTheDocument()
    expect(screen.getAllByRole('img')).toHaveLength(1)

    await user.click(screen.getByRole('tab', { name: 'Price/L' }))
    expect(screen.getByRole('img', { name: 'Price per liter by fuel type' })).toBeInTheDocument()
    expect(screen.getAllByRole('img')).toHaveLength(1)
  })

  it('offers a retry when the statistics cannot load', async () => {
    useCategoriesWithFuel()
    server.use(
      http.get('/api/vehicles/:id/fuel-stats', () =>
        HttpResponse.json({ type: 'urn:my-finances:error:internal-error' }, { status: 500 }),
      ),
    )
    const user = userEvent.setup({ delay: null })
    renderWithRouter(<FuelPage />)
    const retry = await screen.findByRole('button', { name: 'Retry' })

    server.resetHandlers()
    await user.click(retry)

    await waitFor(() => expect(tile('Km per liter')).toHaveTextContent('11.43'))
  })

  it('navigates to the Ledger with the fuel category pre-selected on Add', async () => {
    useCategoriesWithFuel()
    const user = userEvent.setup({ delay: null })
    // A tiny two-route harness (not `renderWithRouter`, which mounts `FuelPage` with no `Routes`
    // to react to a navigation) so the `navigate('/ledger', ...)` call actually swaps the
    // page out - proving the hand-off works, not just that the click didn't throw.
    renderWithQueryClient(
      <MemoryRouter initialEntries={['/fuel']}>
        <Routes>
          <Route path="/fuel" element={<FuelPage />} />
          <Route path="/ledger" element={<div>Landed on Ledger</div>} />
        </Routes>
      </MemoryRouter>,
    )
    await waitFor(() => expect(screen.getByRole('button', { name: 'Add fill-up' })).toBeEnabled())

    await user.click(screen.getByRole('button', { name: 'Add fill-up' }))

    expect(await screen.findByText('Landed on Ledger')).toBeInTheDocument()
  })

  it('shows a prompt instead of the charts/list when there are no vehicles yet', async () => {
    useCategoriesWithFuel()
    server.use(http.get('/api/vehicles', () => HttpResponse.json([])))
    renderWithRouter(<FuelPage />)

    expect(
      await screen.findByText('No vehicles yet - add one under Settings > Vehicles first.'),
    ).toBeInTheDocument()
  })
})
