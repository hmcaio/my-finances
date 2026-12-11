import { afterEach, describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import type { SnapshotSheetRow } from '../../../../api/investments/products/investmentSnapshotSheet'
import { server } from '../../../../mocks/server'
import {
  accountsWithInvestmentHandler,
  seedInvestmentAccount,
} from '../../../../mocks/handlers/accounts'
import { findRow, renderWithRouter, selectOption } from '../../../../test/utils/testUtils'
import { restoreViewport, setViewportWidth, VIEWPORT } from '../../../../test/utils/viewport'
import { InvestmentProductsOverviewSection } from './InvestmentProductsOverviewSection'

function table() {
  return screen.getByRole('table', { name: 'Investment products' })
}

function sheetRow(
  row: Pick<SnapshotSheetRow, 'productId' | 'accountId' | 'accountName' | 'latestSnapshot'> &
    Partial<Pick<SnapshotSheetRow, 'needsSnapshot'>>,
): SnapshotSheetRow {
  return {
    needsSnapshot: false,
    ...row,
    holdingId: `${row.productId}-${row.accountId}`,
    productName: row.productId,
    ticker: null,
  }
}

/** Bitcoin in two accounts, Tesouro Selic never valued, Old CDB closed (so not on the sheet). */
const sheetRows: SnapshotSheetRow[] = [
  sheetRow({
    productId: 'iprod-btc',
    accountId: 'acct-nu',
    accountName: 'Nubank Invest',
    latestSnapshot: { date: '2026-07-01', balance: 250.1 },
  }),
  sheetRow({
    productId: 'iprod-btc',
    accountId: 'acct-inv',
    accountName: 'XP Investimentos',
    latestSnapshot: { date: '2026-08-05', balance: 1234.5 },
  }),
  sheetRow({
    productId: 'iprod-selic',
    accountId: 'acct-inv',
    accountName: 'XP Investimentos',
    latestSnapshot: null,
  }),
]

const SHEET_URL = '/api/investment-snapshot-sheet'
const sheetHandler = http.get(SHEET_URL, () => HttpResponse.json(sheetRows))

// Dates are the plain ones sent, under the suite's non-UTC zone.
const BTC_NUBANK_DATE = 'Jul 01, 2026'
const BTC_XP_DATE = 'Aug 05, 2026'
/** Shown once per latest snapshot, so it marks that the sheet's rows are on screen. */
const BTC_XP_LINE = '1,234.50'

describe('InvestmentProductsOverviewSection', () => {
  it('defaults to the Open status filter, excluding a product whose only holding is closed', async () => {
    renderWithRouter(<InvestmentProductsOverviewSection />)

    expect(await within(table()).findByText('Bitcoin')).toBeInTheDocument()
    expect(within(table()).getByText('Tesouro Selic 2029')).toBeInTheDocument()
    expect(within(table()).queryByText('Old CDB')).not.toBeInTheDocument()
  })

  it('a row links to the product detail page', async () => {
    renderWithRouter(<InvestmentProductsOverviewSection />)

    const link = await within(table()).findByRole('link', { name: 'Bitcoin' })
    expect(link).toHaveAttribute('href', '/investment-products/iprod-btc')
  })

  it('the status filter set to All shows every product, each with its own status', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithRouter(<InvestmentProductsOverviewSection />)
    await within(table()).findByText('Bitcoin')

    await selectOption(user, 'Status filter', 'All')

    expect(await within(table()).findByText('Old CDB')).toBeInTheDocument()
    expect(within(table()).getAllByText('Closed')).toHaveLength(1)
    expect(within(table()).getAllByText('Open')).toHaveLength(2)
  })

  it('filters by account, has a holding there', async () => {
    // The default `/api/accounts` mock excludes the seeded INVESTMENT account for other pages'
    // isolation (its own doc comment); this page needs it in the Account filter's options.
    server.use(accountsWithInvestmentHandler)
    const user = userEvent.setup({ delay: null })
    renderWithRouter(<InvestmentProductsOverviewSection />)
    await within(table()).findByText('Bitcoin')

    await selectOption(user, 'Account filter', seedInvestmentAccount.name)

    // Every seeded holding lives in the one seeded INVESTMENT account, so the open ones still show.
    expect(await within(table()).findByText('Bitcoin')).toBeInTheDocument()
    expect(within(table()).getByText('Tesouro Selic 2029')).toBeInTheDocument()
  })

  it('filters by name, case-insensitive', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithRouter(<InvestmentProductsOverviewSection />)
    await within(table()).findByText('Bitcoin')

    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'bitcoin')

    expect(await within(table()).findByText('Bitcoin')).toBeInTheDocument()
    expect(within(table()).queryByText('Tesouro Selic 2029')).not.toBeInTheDocument()
  })

  describe('latest snapshot (issue #327)', () => {
    afterEach(restoreViewport)

    it('shows one line per open holding, and a dash for a product with none open', async () => {
      server.use(sheetHandler)
      const user = userEvent.setup({ delay: null })
      renderWithRouter(<InvestmentProductsOverviewSection />)
      await within(table()).findByText('Bitcoin')

      await selectOption(user, 'Status filter', 'All')

      const closed = await findRow('Old CDB', within(table()))
      expect(closed.getAllByText('—').length).toBeGreaterThan(0)
      for (const name of ['Account', 'Value', 'Latest snapshot']) {
        expect(within(table()).getByRole('columnheader', { name })).toBeInTheDocument()
      }
      const bitcoin = await findRow('Bitcoin', within(table()))
      // One line per account in each column, never summed.
      for (const text of [
        'Nubank Invest',
        '250.10',
        BTC_NUBANK_DATE,
        'XP Investimentos',
        '1,234.50',
        BTC_XP_DATE,
      ]) {
        expect(bitcoin.getByText(text)).toBeInTheDocument()
      }
      expect(bitcoin.queryByText('1,484.60')).not.toBeInTheDocument()
      const selic = await findRow('Tesouro Selic 2029', within(table()))
      expect(selic.getByText('No snapshot')).toBeInTheDocument()
    })

    it('says "Needs snapshot" in words on a holding the backend flags', async () => {
      server.use(
        http.get(SHEET_URL, () =>
          HttpResponse.json([{ ...sheetRows[0], needsSnapshot: true }, sheetRows[1]]),
        ),
      )
      renderWithRouter(<InvestmentProductsOverviewSection />)

      const bitcoin = await findRow('Bitcoin', within(table()))
      expect(await bitcoin.findByText('Jul 01, 2026 · Needs snapshot')).toBeInTheDocument()
      expect(bitcoin.getByText(BTC_XP_DATE)).toBeInTheDocument()
    })

    it('on a phone card, lists each account with its value and snapshot date', async () => {
      server.use(sheetHandler)
      setViewportWidth(VIEWPORT.mobile)
      renderWithRouter(<InvestmentProductsOverviewSection />)

      const link = await screen.findByRole('link', { name: 'Bitcoin' })
      const card = within(link.closest('li') as HTMLElement)
      for (const text of ['Nubank Invest', '250.10', BTC_NUBANK_DATE, BTC_XP_DATE]) {
        expect(card.getByText(text)).toBeInTheDocument()
      }
    })

    it('keeps the rows back until the snapshot sheet has loaded', async () => {
      let release = () => {}
      const gate = new Promise<void>((resolve) => {
        release = resolve
      })
      server.use(
        http.get(SHEET_URL, async () => {
          await gate
          return HttpResponse.json(sheetRows)
        }),
      )
      renderWithRouter(<InvestmentProductsOverviewSection />)

      // The delayed skeleton: by now every other list has answered.
      expect(await screen.findByText('Loading…')).toBeInTheDocument()
      expect(screen.queryByRole('link', { name: 'Bitcoin' })).not.toBeInTheDocument()

      release()

      expect(await screen.findByText(BTC_XP_LINE)).toBeInTheDocument()
    })

    it('a failed snapshot sheet load offers Retry instead of rows without values', async () => {
      server.use(
        http.get(SHEET_URL, () => new HttpResponse(null, { status: 500 }), { once: true }),
        sheetHandler,
      )
      const user = userEvent.setup({ delay: null })
      renderWithRouter(<InvestmentProductsOverviewSection />)

      expect(await within(table()).findByText(/Could not load data/)).toBeInTheDocument()
      expect(screen.queryByRole('link', { name: 'Bitcoin' })).not.toBeInTheDocument()

      await user.click(screen.getByRole('button', { name: 'Retry' }))

      expect(await screen.findByText(BTC_XP_LINE)).toBeInTheDocument()
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })
  })
})
