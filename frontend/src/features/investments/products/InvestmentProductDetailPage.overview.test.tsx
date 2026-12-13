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
import { findHoldingCard, renderDetail } from './InvestmentProductDetailPage.testSupport'

const bitcoin = seedInvestmentProducts.find((p) => p.id === 'iprod-btc')!

describe('InvestmentProductDetailPage', () => {
  // jsdom has no viewport, which MUI treats as the tablet band: pin the desktop layout so the
  // trades table's record-only columns (hidden on tablet behind the row expander) are visible.
  beforeEach(() => setViewportWidth(VIEWPORT.desktop))
  afterEach(restoreViewport)

  it('heads the page with the name, its category and the way up', async () => {
    renderDetail('iprod-selic')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Tesouro Selic 2029' }),
    ).toBeInTheDocument()
    expect(await screen.findByText('Fixed Income · Tesouro Selic')).toBeInTheDocument()
    expectUpLink('Investments', '/investments?tab=products')
  })

  it('takes the three tiles from the latest point of the value series', async () => {
    server.use(
      http.get('/api/investments/value-series', () =>
        HttpResponse.json([
          {
            productId: 'iprod-btc',
            points: [
              { month: '2026-07', value: 1, contributed: 1, contributedToDate: 1, units: 1 },
              { month: '2026-08', value: 950, contributed: 5, contributedToDate: 505, units: 0.25 },
            ],
          },
        ]),
      ),
    )
    renderDetail()

    const value = within(await screen.findByRole('group', { name: 'Current value' }))
    expect(value.getByText('950.00')).toBeInTheDocument()
    // The newest snapshot of any holding.
    expect(value.getByText('Latest snapshot Aug 05, 2026')).toBeInTheDocument()
    const contributed = within(screen.getByRole('group', { name: 'Contributed to date' }))
    expect(contributed.getByText('505.00')).toBeInTheDocument()
    const units = within(screen.getByRole('group', { name: 'Units' }))
    expect(units.getByText('0.25')).toBeInTheDocument()
    expect(units.getByText('In 1 holding')).toBeInTheDocument()
  })

  it('shows one section at a time and keeps the chosen tab in the address', async () => {
    const user = userEvent.setup({ delay: null })
    renderDetail()

    const overview = await screen.findByRole('tab', { name: 'Overview' })
    expect(overview).toHaveAttribute('aria-selected', 'true')
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Overview',
      'Holdings',
      'Snapshots',
      'Trades',
    ])
    expect(
      screen.queryByRole('region', { name: seedInvestmentAccount.name }),
    ).not.toBeInTheDocument()
    expect(screen.queryByRole('table', { name: 'Trades' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: 'Trades' }))

    expect(screen.getByTestId('search')).toHaveTextContent('?tab=trades')
    expect(await screen.findByRole('table', { name: 'Trades' })).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: 'Value over time' })).not.toBeInTheDocument()
  })

  it('opens the tab the address names, and Overview for one it does not know', async () => {
    renderDetail('iprod-btc', [], '?tab=splits')

    expect(await screen.findByRole('tab', { name: 'Overview' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
  })

  it('draws value and contributed to date, and reveals the monthly table on demand', async () => {
    const user = userEvent.setup({ delay: null })
    renderDetail()

    const chart = await screen.findByRole('img', { name: 'Value over time' })
    expect(
      within(chart).getByText('Aug 2026: value 900.00, contributed 500.00'),
    ).toBeInTheDocument()
    expect(screen.getByText('Last 12 months')).toBeInTheDocument()
    expect(screen.queryByRole('table', { name: 'Monthly values' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Show table' }))

    const monthly = await screen.findByRole('table', { name: 'Monthly values' })
    const august = within(monthly).getByText('Aug 2026').closest('tr')!
    expect(within(august).getByText('900.00')).toBeInTheDocument()
    expect(within(august).getByText('500.00')).toBeInTheDocument()
    expect(within(august).getByText('0.01')).toBeInTheDocument()
    // No snapshot yet in June: a dash, not a zero.
    expect(
      within(within(monthly).getByText('Jun 2026').closest('tr')!).getByText('-'),
    ).toBeVisible()
    expect(screen.getByRole('button', { name: 'Hide table' })).toBeInTheDocument()
  })

  it('shows one card per holding, open ones first, each by account name', async () => {
    const accounts = [
      { ...seedInvestmentAccount, id: 'alpha', name: 'Alpha Broker' },
      { ...seedInvestmentAccount, id: 'zeta', name: 'Zeta Broker' },
      { ...seedInvestmentAccount, id: 'beta', name: 'beta Broker' },
    ]
    server.use(
      http.get('/api/investment-holdings', () =>
        HttpResponse.json(
          accounts.map((a) => ({
            ...seedInvestmentHoldings[0],
            id: a.id,
            accountId: a.id,
            closed: a.id === 'alpha',
            additionalNotes: a.id === 'beta' ? 'Long-term position.' : null,
          })),
        ),
      ),
    )
    renderDetail('iprod-selic', accounts, '?tab=holdings')

    await screen.findByRole('region', { name: 'Zeta Broker' })
    expect(
      screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent),
    ).toEqual(['beta Broker', 'Zeta Broker', 'Alpha Broker'])
    const beta = await findHoldingCard('beta Broker')
    expect(beta.getByText('Notes: Long-term position.')).toBeInTheDocument()
    expect(beta.getByRole('button', { name: 'Buy' })).toBeEnabled()
    const alpha = await findHoldingCard('Alpha Broker')
    expect(alpha.getByText('Closed')).toBeInTheDocument()
    expect(alpha.queryByRole('button', { name: 'Buy' })).not.toBeInTheDocument()
    expect(alpha.queryByRole('button', { name: 'Sell' })).not.toBeInTheDocument()
  })

  it('shows the latest value and freshness on the card', async () => {
    renderDetail('iprod-btc', [], '?tab=holdings')

    const card = await findHoldingCard(seedInvestmentAccount.name)
    expect(card.getByText('900.00')).toBeInTheDocument()
    expect(card.getByText('Aug 05, 2026 · Needs snapshot')).toBeInTheDocument()
    expect(card.getByText('Open')).toBeInTheDocument()
  })

  it('offers to add an opening position on a card without one (F038)', async () => {
    renderDetail('iprod-btc', [], '?tab=holdings')

    const card = await findHoldingCard(seedInvestmentAccount.name)
    expect(await card.findByRole('button', { name: 'Add opening position' })).toBeInTheDocument()
  })

  it('shows the recorded opening position, open, and folds it away (F038)', async () => {
    const user = userEvent.setup({ delay: null })
    investmentOpeningPositionsStore.add({ ...seedOpeningPosition, holdingId: 'iholding-btc' })
    renderDetail('iprod-btc', [], '?tab=holdings')

    const card = await findHoldingCard(seedInvestmentAccount.name)
    const toggle = await card.findByRole('button', { name: /^Opening position/ })
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(card.getByText('6,000.00')).toBeInTheDocument()

    await user.click(toggle)

    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await waitFor(() => expect(card.queryByText('6,000.00')).not.toBeInTheDocument())
  })

  it("picks the snapshots' holding with account chips and keeps it in the address", async () => {
    const user = userEvent.setup({ delay: null })
    const second = { ...seedInvestmentAccount, id: 'acct-inv-2', name: 'Second Broker' }
    const requested: string[] = []
    server.use(
      http.get('/api/investment-holdings', () =>
        HttpResponse.json([
          seedInvestmentHoldings[1],
          { ...seedInvestmentHoldings[1], id: 'iholding-2', accountId: second.id },
        ]),
      ),
      http.get('/api/investment-holdings/:id/snapshots', ({ params }) => {
        requested.push(params.id as string)
        return undefined
      }),
    )
    renderDetail('iprod-btc', [second], '?tab=snapshots')

    const first = await screen.findByRole('button', { name: seedInvestmentAccount.name })
    // By account name: the first card's holding is the default.
    expect(screen.getByRole('button', { name: 'Second Broker' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await user.click(first)

    expect(first).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('search')).toHaveTextContent('holding=iholding-btc')
    await waitFor(() => expect(requested).toContain('iholding-btc'))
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

  it('lists the snapshot history, most recent first', async () => {
    renderDetail('iprod-btc', [], '?tab=snapshots')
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
    renderDetail('iprod-btc', [], '?tab=trades')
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

  it('opens the transfer form as a Buy for this product and closes it after saving', async () => {
    const user = userEvent.setup({ delay: null })
    renderDetail('iprod-btc', [], '?tab=holdings')

    await user.click(await screen.findByRole('button', { name: 'Buy' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('combobox', { name: 'Description' })).toHaveValue('Buy Bitcoin')
    expect(within(dialog).getByRole('combobox', { name: 'Investment Account' })).toHaveTextContent(
      seedInvestmentAccount.name,
    )
    expect(await within(dialog).findByRole('combobox', { name: 'Product' })).toHaveTextContent(
      'Bitcoin',
    )
    // The notes wait behind their button, so the lines and the total stay in view.
    expect(within(dialog).getByRole('button', { name: 'Add notes' })).toBeInTheDocument()

    await selectOption(user, 'Cash Account', seedAccounts[0].name, within(dialog))
    await user.type(within(dialog).getByRole('spinbutton', { name: 'Quantity' }), '1')
    await user.type(within(dialog).getByRole('spinbutton', { name: 'Unit price' }), '100')
    await user.click(within(dialog).getByRole('button', { name: 'Add' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('opens the Sell form with the investment account on the SELL side and "Close this holding" available', async () => {
    const user = userEvent.setup({ delay: null })
    renderDetail('iprod-btc', [], '?tab=holdings')

    await user.click(await screen.findByRole('button', { name: 'Sell' }))

    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('combobox', { name: 'Investment Account' })).toHaveTextContent(
      seedInvestmentAccount.name,
    )
    expect(
      await within(dialog).findByRole('checkbox', { name: 'Close this holding' }),
    ).toBeInTheDocument()
  })

  it('offers no Buy or Sell on a closed holding', async () => {
    renderDetail('iprod-old', [], '?tab=holdings')

    const card = await findHoldingCard(seedInvestmentAccount.name)
    expect(card.queryByRole('button', { name: 'Buy' })).not.toBeInTheDocument()
    expect(card.queryByRole('button', { name: 'Sell' })).not.toBeInTheDocument()
  })

  it('disables Buy and Sell on an open holding of a closed account', async () => {
    renderDetail('iprod-btc', [], '?tab=holdings')
    server.use(
      http.get('/api/accounts', () =>
        HttpResponse.json([{ ...seedInvestmentAccount, closed: true }]),
      ),
    )

    const card = await findHoldingCard(seedInvestmentAccount.name)
    expect(card.getByRole('button', { name: 'Buy' })).toBeDisabled()
    expect(card.getByRole('button', { name: 'Sell' })).toBeDisabled()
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

    it('renders the monthly-values table as cards', async () => {
      const user = userEvent.setup({ delay: null })
      renderDetail()
      await user.click(await screen.findByRole('button', { name: 'Show table' }))

      expect(screen.queryByRole('table', { name: 'Monthly values' })).not.toBeInTheDocument()
      const monthly = await screen.findByRole('list', { name: 'Monthly values' })
      expect(within(monthly).getByText('Aug 2026', { exact: false })).toBeInTheDocument()
    })

    it('renders the trades as cards', async () => {
      renderDetail('iprod-btc', [], '?tab=trades')

      const trades = await screen.findByRole('list', { name: 'Trades' })
      expect(
        await within(trades).findByText(formatDate(seedBitcoinBuyTransfer.date, 'en')),
      ).toBeInTheDocument()
      expect(screen.queryByRole('table', { name: 'Trades' })).not.toBeInTheDocument()
    })

    it('keeps the two-column snapshot history a table', async () => {
      renderDetail('iprod-btc', [], '?tab=snapshots')

      expect(await screen.findByRole('table', { name: 'Snapshot history' })).toBeInTheDocument()
    })
  })

  describe('tablet', () => {
    beforeEach(() => setViewportWidth(VIEWPORT.tablet))

    it('keeps the trades table without the record-only columns, reachable through the row expander', async () => {
      const user = userEvent.setup({ delay: null })
      renderDetail('iprod-btc', [], '?tab=trades')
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
