import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { server } from '../../../mocks/server'
import { seedAccounts, seedInvestmentAccount } from '../../../mocks/handlers/accounts'
import { seedInvestmentCategories } from '../../../mocks/handlers/investmentCategories'
import { investmentHoldingsStore } from '../../../mocks/handlers/investmentHoldings'
import { investmentProductsStore } from '../../../mocks/handlers/investmentProducts'
import { seedFiiPortfolio, seedFiiPortfolioTotals } from '../../../mocks/handlers/fiiPortfolio'
import type { InvestmentCategory } from '../../../api/investments/taxonomy/investmentCategories'
import { renderWithQueryClient } from '../../../test/utils/renderWithQueryClient'
import { selectOption } from '../../../test/utils/testUtils'
import { currentMonth, shiftMonth } from '../../../utils/localDate'
import { formatMoney } from '../../../i18n/format'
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

  describe('totals and tabs (F046)', () => {
    function tile(name: string) {
      return within(screen.getByRole('group', { name }))
    }

    it('shows the portfolio totals and the shown month dividends in four tiles', async () => {
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date(2026, 7, 20))
      let asked: Record<string, string> = {}
      server.use(
        http.get('/api/fii/portfolio', () =>
          HttpResponse.json({
            rows: seedFiiPortfolio,
            // Not the rows' sums, so a figure summed in the browser would show.
            totals: { currentValue: 2365.9, contributed: 2240, cotasHeld: 21 },
          }),
        ),
        http.get('/api/fii/dividends/totals', ({ request }) => {
          asked = Object.fromEntries(new URL(request.url).searchParams)
          return HttpResponse.json([{ month: '2026-08', amount: 18.4 }])
        }),
      )
      renderWithQueryClient(<FiiPage />)

      await portfolioTable().findByText('KNRI11')
      expect(tile('Current value').getByText('2,365.90')).toBeInTheDocument()
      expect(tile('Contributed').getByText('2,240.00')).toBeInTheDocument()
      expect(tile('Cotas held').getByText('21')).toBeInTheDocument()
      expect(await tile('Dividends this month').findByText('18.40')).toBeInTheDocument()
      expect(asked).toEqual({ groupBy: 'MONTH', from: '2026-08-01', to: '2026-08-31' })
    })

    it('never shows the previous month totals under the month being loaded (issue #394)', async () => {
      const user = userEvent.setup({ delay: null })
      let release = () => {}
      const gate = new Promise<void>((resolve) => {
        release = resolve
      })
      const thisMonth = currentMonth()
      server.use(
        http.get('/api/fii/portfolio', async ({ request }) => {
          if (new URL(request.url).searchParams.get('month') === thisMonth) {
            return HttpResponse.json({
              rows: seedFiiPortfolio,
              totals: { currentValue: 2365.9, contributed: 2240, cotasHeld: 21 },
            })
          }
          await gate
          return HttpResponse.json({
            rows: [],
            totals: { currentValue: 100, contributed: 90, cotasHeld: 3 },
          })
        }),
      )
      renderWithQueryClient(<FiiPage />)
      expect(await tile('Current value').findByText('2,365.90')).toBeInTheDocument()

      await user.click(screen.getByRole('button', { name: 'Previous portfolio month' }))

      // The rows stay (the previous data is kept while loading); the totals do not stand in.
      await waitFor(() => expect(tile('Current value').getByText('—')).toBeInTheDocument())
      expect(portfolioTable().getByText('KNRI11')).toBeInTheDocument()
      for (const name of ['Current value', 'Contributed', 'Cotas held']) {
        expect(tile(name).getByText('—')).toBeInTheDocument()
      }
      expect(screen.queryByText('2,365.90')).not.toBeInTheDocument()
      expect(screen.queryByText('2,240.00')).not.toBeInTheDocument()

      release()
      expect(await tile('Current value').findByText('100.00')).toBeInTheDocument()
      expect(tile('Cotas held').getByText('3')).toBeInTheDocument()
    })

    it('shows zero dividends for a month with none', async () => {
      server.use(http.get('/api/fii/dividends/totals', () => HttpResponse.json([])))
      renderWithQueryClient(<FiiPage />)

      await portfolioTable().findByText('KNRI11')
      expect(await tile('Dividends this month').findByText('0.00')).toBeInTheDocument()
    })

    it('opens on Holdings and switches to Dividends and Allocation plan', async () => {
      const user = userEvent.setup({ delay: null })
      renderWithQueryClient(<FiiPage />)
      await portfolioTable().findByText('KNRI11')
      expect(screen.getByRole('tab', { name: 'Holdings' })).toHaveAttribute('aria-selected', 'true')
      expect(screen.queryByText('Totals by ticker')).not.toBeInTheDocument()

      await user.click(screen.getByRole('tab', { name: 'Dividends' }))

      expect(await screen.findByText('Totals by ticker')).toBeInTheDocument()
      expect(screen.queryByRole('table', { name: 'FII portfolio' })).not.toBeInTheDocument()

      await user.click(screen.getByRole('tab', { name: 'Allocation plan' }))

      expect(screen.queryByText('Totals by ticker')).not.toBeInTheDocument()
      expect(await screen.findAllByLabelText('Target %')).toHaveLength(2)
    })

    it('compares actual and planned as bars, with no pie chart', async () => {
      renderWithQueryClient(<FiiPage />)

      const card = within(await screen.findByRole('region', { name: 'Actual vs planned' }))
      expect(await card.findByText('Shopping Malls')).toBeInTheDocument()
      expect(card.getByText('+13.6 pp')).toBeInTheDocument()
      expect(screen.queryByRole('img', { name: 'Actual allocation' })).not.toBeInTheDocument()
      expect(screen.queryByRole('img', { name: 'Planned allocation' })).not.toBeInTheDocument()
    })

    it('says "Needs snapshot" in words beside the snapshot date', async () => {
      renderWithQueryClient(<FiiPage />)

      expect(await portfolioTable().findByText('Jan 01, 2026 · Needs snapshot')).toBeInTheDocument()
      expect(portfolioTable().getByText('Jan 01, 2026')).toBeInTheDocument()
    })
  })

  it('sets an allocation plan summing to 100% and shows it saved', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<FiiPage />)
    await portfolioTable().findByText('KNRI11')
    await user.click(screen.getByRole('tab', { name: 'Allocation plan' }))
    // An intro above inputs is body2 (#377).
    expect(await screen.findByText(/^A percentage per FII/)).toHaveClass('MuiTypography-body2')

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
    await user.click(screen.getByRole('tab', { name: 'Allocation plan' }))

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
    expect(await screen.findByText('Jan 15, 2026')).toBeInTheDocument()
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

  it('lists the ticker picker by ticker, not by the product name behind it', async () => {
    investmentProductsStore.add({
      id: 'iprod-aaaa11',
      investmentCategoryId: 'icat-variable',
      investmentSubcategoryId: FII_SUBCATEGORY_ID,
      name: 'Zeta Fundo',
      additionalNotes: null,
      closed: false,
      ticker: 'AAAA11',
      segmentId: 'iseg-logistica',
    })
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<FiiPage />)
    await portfolioTable().findByText('KNRI11')

    await user.click(screen.getByRole('button', { name: 'Register dividend' }))
    const dialog = within(await screen.findByRole('dialog'))
    await user.click(dialog.getByRole('combobox', { name: 'Ticker' }))
    await screen.findByRole('option', { name: 'AAAA11' })

    expect(
      screen.getAllByRole('option', { name: /11$/ }).map((option) => option.textContent),
    ).toEqual(['AAAA11', 'HGLG11', 'KNRI11'])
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
    for (const name of ['Previous portfolio month', 'Next portfolio month']) {
      expect(screen.getAllByRole('button', { name }), name).toHaveLength(1)
    }

    await userEvent.setup({ delay: null }).click(screen.getByRole('tab', { name: 'Dividends' }))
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

  it('hides "Needs snapshot" once a past month is selected, and shows it again for the current month', async () => {
    // The backend flags today's view only (the mock sends the flag for every month).
    server.use(
      http.get('/api/fii/portfolio', ({ request }) => {
        const past = new URL(request.url).searchParams.get('month') !== currentMonth()
        return HttpResponse.json({
          rows: seedFiiPortfolio.map((row) => (past ? { ...row, needsSnapshot: false } : row)),
          totals: seedFiiPortfolioTotals,
        })
      }),
    )
    renderWithQueryClient(<FiiPage />)
    const flagged = 'Jan 01, 2026 · Needs snapshot'
    expect(await portfolioTable().findByText(flagged)).toBeInTheDocument()

    setPicker('Month', '2026-01')

    // The table goes through a loading skeleton while the new month is fetched.
    await waitFor(() => {
      expect(portfolioTable().getAllByText('Jan 01, 2026')).toHaveLength(2)
    })
    expect(portfolioTable().queryByText(flagged)).not.toBeInTheDocument()

    setPicker('Month', currentMonth())

    await waitFor(() => {
      expect(portfolioTable().getByText(flagged)).toBeInTheDocument()
    })
  })
})
