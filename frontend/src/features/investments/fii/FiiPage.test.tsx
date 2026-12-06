import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { server } from '../../../mocks/server'
import { seedAccounts, seedInvestmentAccount } from '../../../mocks/handlers/accounts'
import { seedInvestmentCategories } from '../../../mocks/handlers/investmentCategories'
import { investmentHoldingsStore } from '../../../mocks/handlers/investmentHoldings'
import { investmentProductsStore } from '../../../mocks/handlers/investmentProducts'
import { seedFiiPortfolio } from '../../../mocks/handlers/fiiPortfolio'
import { seedDividends } from '../../../mocks/handlers/fiiDividends'
import type { InvestmentCategory } from '../../../api/investments/taxonomy/investmentCategories'
import { renderWithQueryClient } from '../../../test/utils/renderWithQueryClient'
import { selectOption } from '../../../test/utils/testUtils'
import { currentMonth, shiftMonth } from '../../../utils/localDate'
import { formatMoney } from '../../../i18n/format'
import { restoreViewport, setViewportWidth, VIEWPORT } from '../../../test/utils/viewport'
import { FiiPage } from './FiiPage'
import { pickerInput, setPicker, shownAs } from '../../../test/utils/pickers'

/** The month after `currentMonth()`, `YYYY-MM` (handles the December-to-January rollover). */
function nextMonth(): string {
  const [year, month] = currentMonth().split('-').map(Number)
  const next = month === 12 ? { y: year + 1, m: 1 } : { y: year, m: month + 1 }
  return `${next.y}-${String(next.m).padStart(2, '0')}`
}

/**
 * The default seeds (`investmentCategories.ts`/`investmentProducts.ts`) have no "REITs (FIIs)"
 * sub-category or FII products - every other page's tests rely on that not being there. This
 * test's own FII fixtures are layered on top via `server.use`, following the same
 * "a row only a few tests need stays out of the default seed" convention as `seedFuelCategory`.
 */
const FII_SUBCATEGORY_ID = 'isub-fii-test'

function withFiiTaxonomy() {
  const categoriesWithFii: InvestmentCategory[] = seedInvestmentCategories.map((c) =>
    c.id === 'icat-variable'
      ? {
          ...c,
          subcategories: [...c.subcategories, { id: FII_SUBCATEGORY_ID, name: 'REITs (FIIs)' }],
        }
      : c,
  )
  server.use(http.get('/api/investment-categories', () => HttpResponse.json(categoriesWithFii)))
  investmentProductsStore.add({
    id: 'iprod-knri11',
    investmentCategoryId: 'icat-variable',
    investmentSubcategoryId: FII_SUBCATEGORY_ID,
    name: 'Kinea Renda Imobiliaria',
    additionalNotes: null,
    closed: false,
    ticker: 'KNRI11',
    segmentId: 'iseg-shoppings',
  })
  investmentProductsStore.add({
    id: 'iprod-hglg11',
    investmentCategoryId: 'icat-variable',
    investmentSubcategoryId: FII_SUBCATEGORY_ID,
    name: 'CSHG Logistica',
    additionalNotes: null,
    closed: false,
    ticker: 'HGLG11',
    segmentId: 'iseg-logistica',
  })
  investmentHoldingsStore.add({
    id: 'iholding-knri11',
    productId: 'iprod-knri11',
    accountId: seedInvestmentAccount.id,
    closedDate: null,
    closed: false,
    additionalNotes: null,
    hasHistory: false,
    needsSnapshot: false,
    latestSnapshot: null,
  })
}

/**
 * Scopes queries to the portfolio table - "KNRI11"/"HGLG11" also appear in the allocation plan
 * editor, the chart legends and (once opened) the Register Dividend select, so an unscoped text
 * query on this page is ambiguous.
 */
function portfolioTable() {
  return within(screen.getByRole('table', { name: 'FII portfolio' }))
}

describe('FiiPage', () => {
  beforeEach(() => withFiiTaxonomy())
  afterEach(() => {
    vi.useRealTimers()
    server.resetHandlers()
  })

  it('lists the FII portfolio with ticker, cotas held and current value', async () => {
    renderWithQueryClient(<FiiPage />)

    const table = portfolioTable()
    expect(await table.findByText('KNRI11')).toBeInTheDocument()
    expect(table.getByText('HGLG11')).toBeInTheDocument()
    // "Contributed" is a low tablet-priority column (hidden behind the row's chevron in jsdom's
    // default tablet band) - "Current value" is always visible.
    expect(table.getByText(formatMoney(seedFiiPortfolio[0].currentValue, 'en'))).toBeInTheDocument()
  })

  it('renders both nested allocation charts with tickers nested under their segment', async () => {
    renderWithQueryClient(<FiiPage />)

    expect(await screen.findByRole('img', { name: 'Actual allocation' })).toBeInTheDocument()
    const actualLegend = screen.getByRole('list', { name: 'Actual allocation legend' })
    expect(within(actualLegend).getByText('Shoppings')).toBeInTheDocument()
    expect(within(actualLegend).getByText('KNRI11')).toBeInTheDocument()

    expect(screen.getByRole('img', { name: 'Planned allocation' })).toBeInTheDocument()
    const plannedLegend = screen.getByRole('list', { name: 'Planned allocation legend' })
    expect(within(plannedLegend).getByText('Logistica')).toBeInTheDocument()
    expect(within(plannedLegend).getByText('HGLG11')).toBeInTheDocument()
  })

  it('sets an allocation plan summing to 100% and shows it saved', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<FiiPage />)
    await portfolioTable().findByText('KNRI11')
    await user.click(screen.getByRole('tab', { name: 'Allocation Plan' }))

    const targetInputs = await screen.findAllByLabelText('Target %')
    await user.type(targetInputs[0], '60')
    await user.type(targetInputs[1], '40')
    await user.click(screen.getByRole('button', { name: 'Save allocation' }))

    expect(await screen.findByText('Saved.')).toBeInTheDocument()
  })

  it('rejects an allocation plan that does not sum to 100%', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<FiiPage />)
    await portfolioTable().findByText('KNRI11')
    await user.click(screen.getByRole('tab', { name: 'Allocation Plan' }))

    const targetInputs = await screen.findAllByLabelText('Target %')
    await user.type(targetInputs[0], '50')
    await user.type(targetInputs[1], '40')

    expect(screen.getByRole('button', { name: 'Save allocation' })).toBeDisabled()
  })

  it('shows dividend history with totals by ticker and by month', async () => {
    // The history opens on the current month: pin it to the seeded dividend's.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 0, 20))
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<FiiPage />)
    await portfolioTable().findByText('KNRI11')
    await user.click(screen.getByRole('tab', { name: 'Dividends' }))

    expect(await screen.findByText('Totals by ticker')).toBeInTheDocument()
    expect(screen.getByText('Totals by month')).toBeInTheDocument()
    expect(await screen.findByText(seedDividends[0].date)).toBeInTheDocument()
  })

  it('defaults to the Dividends tab, and switching to Allocation Plan hides it', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<FiiPage />)
    await portfolioTable().findByText('KNRI11')

    expect(await screen.findByText('Totals by ticker')).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: 'Allocation Plan' }))

    expect(screen.queryByText('Totals by ticker')).not.toBeInTheDocument()
    expect(await screen.findAllByLabelText('Target %')).toHaveLength(2)
  })

  it('opens the Register Dividend dialog with only FII products in the ticker picker', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<FiiPage />)
    await portfolioTable().findByText('KNRI11')

    await user.click(screen.getByRole('button', { name: 'Register dividend' }))
    const dialog = within(await screen.findByRole('dialog'))
    await user.click(dialog.getByRole('combobox', { name: 'Ticker' }))

    expect(await screen.findByRole('option', { name: 'KNRI11' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'HGLG11' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Bitcoin' })).not.toBeInTheDocument()
  })

  it('shows the account name, not the raw holding id, in the Holding picker', async () => {
    // The default accounts handler excludes the investment account from the list (every other
    // page only ever needs it absent, e.g. the generic transaction form's account picker) - this
    // is the one place that needs it present, to resolve a holding's accountId to a name.
    server.use(
      http.get('/api/accounts', () => HttpResponse.json([...seedAccounts, seedInvestmentAccount])),
    )
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<FiiPage />)
    await portfolioTable().findByText('KNRI11')

    await user.click(screen.getByRole('button', { name: 'Register dividend' }))
    const dialog = within(await screen.findByRole('dialog'))
    await selectOption(user, 'Ticker', 'KNRI11', dialog)
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument())
    await user.click(dialog.getByRole('combobox', { name: 'Holding' }))

    expect(
      await screen.findByRole('option', { name: seedInvestmentAccount.name }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'iholding-knri11' })).not.toBeInTheDocument()
  })

  it('filters the status select to OPEN by default', async () => {
    renderWithQueryClient(<FiiPage />)

    await portfolioTable().findByText('KNRI11')
    expect(screen.getByRole('combobox', { name: 'Status' })).toHaveTextContent('Open')
  })

  it('switches to the ALL status and still shows both tickers', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<FiiPage />)
    await portfolioTable().findByText('KNRI11')

    await selectOption(user, 'Status', 'All')

    const table = portfolioTable()
    expect(await table.findByText('KNRI11')).toBeInTheDocument()
    expect(table.getByText('HGLG11')).toBeInTheDocument()
  })

  it('defaults the month picker to the current month', async () => {
    renderWithQueryClient(<FiiPage />)

    await portfolioTable().findByText('KNRI11')
    expect(pickerInput('Month')).toHaveValue(shownAs(currentMonth()))
  })

  it('names each pair of month arrows after the month it moves', async () => {
    renderWithQueryClient(<FiiPage />)
    await portfolioTable().findByText('KNRI11')
    await screen.findByRole('tabpanel', { name: 'Dividends' })

    for (const name of [
      'Previous portfolio month',
      'Next portfolio month',
      'Previous dividend month',
      'Next dividend month',
    ]) {
      expect(screen.getAllByRole('button', { name }), name).toHaveLength(1)
    }
  })

  it('steps the portfolio month with the arrows, never past the current month', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<FiiPage />)
    await portfolioTable().findByText('KNRI11')
    const next = screen.getByRole('button', { name: 'Next portfolio month' })
    expect(next).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Previous portfolio month' }))
    expect(pickerInput('Month')).toHaveValue(shownAs(shiftMonth(currentMonth(), -1)))

    await user.click(next)
    expect(pickerInput('Month')).toHaveValue(shownAs(currentMonth()))
  })

  it('clamps a future month back to the current month', async () => {
    renderWithQueryClient(<FiiPage />)
    await portfolioTable().findByText('KNRI11')

    setPicker('Month', nextMonth())

    expect(pickerInput('Month')).toHaveValue(shownAs(currentMonth()))
  })

  it('hides the needsSnapshot badge once a past month is selected, and shows it again for the current month', async () => {
    renderWithQueryClient(<FiiPage />)
    const table = portfolioTable()
    await table.findByText('HGLG11')
    // HGLG11's seed row has needsSnapshot: true, so today's value carries the "*" badge.
    const flaggedValue = `${formatMoney(seedFiiPortfolio[1].currentValue, 'en')} *`
    const plainValue = formatMoney(seedFiiPortfolio[1].currentValue, 'en')
    expect(table.getByText(flaggedValue)).toBeInTheDocument()

    setPicker('Month', '2026-01')

    // Wait for the refetch under the new month to land (the table goes through a loading
    // skeleton in between, where neither value is present) before asserting on its result.
    await waitFor(() => {
      expect(portfolioTable().getByText(plainValue)).toBeInTheDocument()
    })
    expect(portfolioTable().queryByText(flaggedValue)).not.toBeInTheDocument()

    setPicker('Month', currentMonth())

    await waitFor(() => {
      expect(portfolioTable().getByText(flaggedValue)).toBeInTheDocument()
    })
  })

  describe('allocation charts by width (F040)', () => {
    afterEach(restoreViewport)

    it('on a phone shows both donuts without legends and one comparison table', async () => {
      setViewportWidth(VIEWPORT.mobile)
      renderWithQueryClient(<FiiPage />)

      expect(await screen.findByRole('img', { name: 'Actual allocation' })).toBeInTheDocument()
      expect(screen.getByRole('img', { name: 'Planned allocation' })).toBeInTheDocument()
      expect(
        screen.queryByRole('list', { name: 'Actual allocation legend' }),
      ).not.toBeInTheDocument()
      expect(
        screen.queryByRole('list', { name: 'Planned allocation legend' }),
      ).not.toBeInTheDocument()
      const comparison = await screen.findByRole('table', {
        name: 'Actual versus planned allocation',
      })
      expect(await within(comparison).findByText('Shoppings')).toBeInTheDocument()
      expect(within(comparison).getByText('KNRI11')).toBeInTheDocument()
    })

    it.each([
      ['tablet', VIEWPORT.tablet],
      ['desktop', VIEWPORT.desktop],
    ])('on %s keeps a legend beside each donut and no comparison table', async (_band, width) => {
      setViewportWidth(width)
      renderWithQueryClient(<FiiPage />)

      expect(
        await screen.findByRole('list', { name: 'Actual allocation legend' }),
      ).toBeInTheDocument()
      expect(screen.getByRole('list', { name: 'Planned allocation legend' })).toBeInTheDocument()
      expect(
        screen.queryByRole('table', { name: 'Actual versus planned allocation' }),
      ).not.toBeInTheDocument()
    })
  })
})
