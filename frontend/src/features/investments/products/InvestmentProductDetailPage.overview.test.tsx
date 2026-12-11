import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { server } from '../../../mocks/server'
import { seedAccounts, seedInvestmentAccount } from '../../../mocks/handlers/accounts'
import { seedInvestmentHoldings } from '../../../mocks/handlers/investmentHoldings'
import { seedInvestmentProducts } from '../../../mocks/handlers/investmentProducts'
import {
  investmentOpeningPositionsStore,
  seedOpeningPosition,
} from '../../../mocks/handlers/investmentOpeningPositions'
import { seedBitcoinSnapshots } from '../../../mocks/handlers/investmentSnapshots'
import { seedBitcoinBuyTransfer, seedBitcoinSellTransfer } from '../../../mocks/handlers/transfers'
import { expectUpLink } from '../../../test/contracts/upLink'
import { selectOption } from '../../../test/utils/testUtils'
import { restoreViewport, setViewportWidth, VIEWPORT } from '../../../test/utils/viewport'
import { formatDate } from '../../../i18n/format'
import { renderDetail } from './InvestmentProductDetailPage.testSupport'

const bitcoin = seedInvestmentProducts.find((p) => p.id === 'iprod-btc')!

describe('InvestmentProductDetailPage', () => {
  // jsdom has no viewport, which MUI treats as the tablet band: pin the desktop layout so the
  // trades table's record-only columns (hidden on tablet behind the row expander) are visible.
  beforeEach(() => setViewportWidth(VIEWPORT.desktop))
  afterEach(restoreViewport)

  it('shows the product, its latest value and the needs-snapshot badge', async () => {
    renderDetail()

    expect(await screen.findByRole('heading', { name: 'Bitcoin' })).toBeInTheDocument()
    expect(screen.getByText('Needs snapshot')).toBeInTheDocument()
    expect(screen.getByText('Latest snapshot Aug 05, 2026')).toBeInTheDocument()
    // The big figure is the latest snapshot (also a row of the history table below).
    expect(screen.getAllByText('900.00').length).toBeGreaterThan(0)
    expectUpLink('Investments', '/investments?tab=products')
    // Panels are h2s under the page's h1.
    for (const name of ['Holdings', 'Snapshots', 'Trades']) {
      expect(screen.getByRole('heading', { level: 2, name })).toBeInTheDocument()
    }
  })

  it('lists the holdings by account name and selects the first of them', async () => {
    const accounts = [
      { ...seedInvestmentAccount, id: 'zeta', name: 'Zeta Broker' },
      { ...seedInvestmentAccount, id: 'beta', name: 'beta Broker' },
      { ...seedInvestmentAccount, id: 'agora', name: 'Ágora Broker' },
    ]
    server.use(
      http.get('/api/investment-holdings', () =>
        HttpResponse.json(
          accounts.map((a) => ({ ...seedInvestmentHoldings[0], id: a.id, accountId: a.id })),
        ),
      ),
    )
    renderDetail('iprod-selic', accounts)

    const table = await screen.findByRole('table', { name: 'Holdings' })
    await within(table).findByText('Zeta Broker')
    expect(
      within(table)
        .getAllByText(/ Broker$/)
        .map((cell) => cell.textContent),
    ).toEqual(['Ágora Broker', 'beta Broker', 'Zeta Broker'])
    // Not the first holding's account: a product is held in several, Investments is its parent.
    expectUpLink('Investments', '/investments?tab=products')
  })

  it('lists, read-only, the goals the product is allocated to as chips linking to them (F039)', async () => {
    renderDetail('iprod-selic')

    expect(await screen.findByText('Allocated to')).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: 'Car · 60%' })).toHaveAttribute(
      'href',
      '/goals/goal-car',
    )
  })

  it('shows no "Allocated to" list for a product no goal uses (F039)', async () => {
    renderDetail('iprod-btc')
    await screen.findByRole('heading', { name: 'Bitcoin' })

    await waitFor(() => expect(screen.queryByText('Allocated to')).not.toBeInTheDocument())
  })

  it("shows the selected holding's opening position card, with an add action when there is none (F038)", async () => {
    renderDetail('iprod-btc')

    expect(await screen.findByText('Opening position')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Add opening position' })).toBeInTheDocument()
  })

  it('shows the recorded opening position of the holding (F038)', async () => {
    investmentOpeningPositionsStore.add({ ...seedOpeningPosition, holdingId: 'iholding-btc' })
    renderDetail('iprod-btc')

    expect(await screen.findByText('Amount contributed')).toBeInTheDocument()
    expect(screen.getByText('6,000.00')).toBeInTheDocument()
  })

  it('lists the snapshot history, most recent first', async () => {
    renderDetail()
    const history = await screen.findByRole('table', { name: 'Snapshot history' })
    // The snapshot query only starts once the holdings list resolves (one round trip after the
    // table itself appears), so wait for real data before reading the rows.
    await within(history).findByText(formatDate(seedBitcoinSnapshots[0].date, 'en'))

    const dates = within(history)
      .getAllByRole('row')
      .slice(1)
      .map((row) => within(row).getAllByRole('cell')[0].textContent)
    expect(dates).toEqual(seedBitcoinSnapshots.map((s) => formatDate(s.date, 'en')))
  })

  it('lists one row per line with its derived side, quantity/unit price and a link to the confirmation', async () => {
    renderDetail()
    const trades = await screen.findByRole('table', { name: 'Trades' })
    await within(trades).findByText(formatDate(seedBitcoinBuyTransfer.date, 'en'))

    const buy = within(trades)
      .getByText(formatDate(seedBitcoinBuyTransfer.date, 'en'))
      .closest('tr')!
    expect(within(buy).getByText('Buy')).toBeInTheDocument()
    expect(within(buy).getByText('0.01')).toBeInTheDocument()
    expect(within(buy).getByText('100000')).toBeInTheDocument()
    expect(within(buy).getByRole('link', { name: 'View confirmation' })).toHaveAttribute(
      'href',
      `/ledger?focus=${seedBitcoinBuyTransfer.id}`,
    )
    const sell = within(trades)
      .getByText(formatDate(seedBitcoinSellTransfer.date, 'en'))
      .closest('tr')!
    expect(within(sell).getByText('Sell')).toBeInTheDocument()
    // No Taxes column at all - a confirmation's taxes cover its whole settlement, not one line.
    expect(within(trades).queryByRole('columnheader', { name: 'Taxes' })).not.toBeInTheDocument()
  })

  it('draws the value/contribution chart and lists the raw monthly numbers with units', async () => {
    renderDetail()

    const chart = await screen.findByRole('img', { name: /Value and contributions/ })
    // Tooltips and axis name the month, never its raw `YYYY-MM`.
    expect(within(chart).getByText('Aug 2026: value 900.00')).toBeInTheDocument()
    expect(within(chart).getByText('Aug 2026: contributed 500.00')).toBeInTheDocument()
    expect(within(chart).queryByText(/2026-0\d/)).not.toBeInTheDocument()
    const monthly = await screen.findByRole('table', { name: 'Monthly values' })
    expect(within(monthly).getByText('Jun 2026')).toBeInTheDocument()
    const august = within(monthly).getByText('Aug 2026').closest('tr')!
    expect(within(august).getByText('900.00')).toBeInTheDocument()
    expect(within(august).getByText('500.00')).toBeInTheDocument()
    expect(within(august).getByText('0.01')).toBeInTheDocument()
    // No snapshot yet in June: a dash, not a zero.
    expect(
      within(within(monthly).getByText('Jun 2026').closest('tr')!).getByText('-'),
    ).toBeVisible()
  })

  it('opens the transfer form as a Buy for this product and closes it after saving', async () => {
    const user = userEvent.setup({ delay: null })
    renderDetail()
    await screen.findByRole('heading', { name: 'Bitcoin' })

    await user.click(screen.getByRole('button', { name: 'Buy' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('combobox', { name: 'Description' })).toHaveValue('Buy Bitcoin')
    expect(within(dialog).getByRole('combobox', { name: 'Investment Account' })).toHaveTextContent(
      seedInvestmentAccount.name,
    )
    expect(await within(dialog).findByRole('combobox', { name: 'Product' })).toHaveTextContent(
      'Bitcoin',
    )

    await selectOption(user, 'Cash Account', seedAccounts[0].name, within(dialog))
    await user.type(within(dialog).getByRole('spinbutton', { name: 'Quantity' }), '1')
    await user.type(within(dialog).getByRole('spinbutton', { name: 'Unit price' }), '100')
    await user.click(within(dialog).getByRole('button', { name: 'Add' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('opens the Sell form with the investment account on the SELL side and "Close this holding" available', async () => {
    const user = userEvent.setup({ delay: null })
    renderDetail()
    await screen.findByRole('heading', { name: 'Bitcoin' })

    await user.click(screen.getByRole('button', { name: 'Sell' }))

    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('combobox', { name: 'Investment Account' })).toHaveTextContent(
      seedInvestmentAccount.name,
    )
    expect(
      await within(dialog).findByRole('checkbox', { name: 'Close this holding' }),
    ).toBeInTheDocument()
  })

  it('disables Buy and Sell on a closed product', async () => {
    renderDetail('iprod-old')

    expect(await screen.findByRole('heading', { name: 'Old CDB' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Buy' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Sell' })).toBeDisabled()
  })

  it('shows an error for an unknown product', async () => {
    renderDetail('iprod-missing')

    expect(await screen.findByText('Investment product not found.')).toBeInTheDocument()
  })

  it('shows a loading skeleton only when the first fetch is slow, then the product', async () => {
    server.use(
      http.get('/api/investment-products/:id', async () => {
        await delay(400)
        return HttpResponse.json(bitcoin)
      }),
    )
    renderDetail()

    expect(await screen.findByRole('status', { name: 'Loading product' })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Bitcoin' })).toBeInTheDocument()
    expect(screen.queryByRole('status', { name: 'Loading product' })).not.toBeInTheDocument()
  })

  it('shows the failure message when the product cannot be loaded', async () => {
    server.use(
      http.get('/api/investment-products/:id', () => new HttpResponse(null, { status: 500 })),
    )
    renderDetail()

    expect(await screen.findByText(/Request failed with status 500/)).toBeInTheDocument()
  })
})

describe('InvestmentProductDetailPage responsive layout (F021)', () => {
  afterEach(restoreViewport)

  describe('mobile', () => {
    beforeEach(() => setViewportWidth(VIEWPORT.mobile))

    it('renders the monthly-values and trades tables as cards, but keeps the two-column snapshot history a table', async () => {
      renderDetail()
      await screen.findByRole('heading', { name: 'Bitcoin' })

      expect(screen.queryByRole('table', { name: 'Monthly values' })).not.toBeInTheDocument()
      const monthly = await screen.findByRole('list', { name: 'Monthly values' })
      expect(within(monthly).getByText('Aug 2026', { exact: false })).toBeInTheDocument()

      expect(screen.queryByRole('table', { name: 'Trades' })).not.toBeInTheDocument()
      const trades = await screen.findByRole('list', { name: 'Trades' })
      expect(
        within(trades).getByText(formatDate(seedBitcoinBuyTransfer.date, 'en')),
      ).toBeInTheDocument()

      // Only two data columns (Date, Balance): stays a table even on mobile (F021's 1-2-column rule).
      expect(await screen.findByRole('table', { name: 'Snapshot history' })).toBeInTheDocument()
    })
  })

  describe('tablet', () => {
    beforeEach(() => setViewportWidth(VIEWPORT.tablet))

    it('keeps the trades table without the record-only columns, reachable through the row expander', async () => {
      const user = userEvent.setup({ delay: null })
      renderDetail()
      const trades = await screen.findByRole('table', { name: 'Trades' })

      expect(within(trades).getByRole('columnheader', { name: 'Quantity' })).toBeInTheDocument()
      expect(
        within(trades).queryByRole('columnheader', { name: 'Unit price' }),
      ).not.toBeInTheDocument()
      expect(
        within(trades).queryByRole('columnheader', { name: 'Resulting balance' }),
      ).not.toBeInTheDocument()

      const row = (
        await within(trades).findByText(formatDate(seedBitcoinBuyTransfer.date, 'en'))
      ).closest('tr')!
      await user.click(within(row).getByRole('button', { name: 'Show details' }))
      // The unit price (100000) only appears in the expanded trade details, unlike the quantity
      // (0.01), which also shows up in the monthly-values table's Units column.
      expect(await screen.findByText('100000')).toBeInTheDocument()
    })
  })
})
