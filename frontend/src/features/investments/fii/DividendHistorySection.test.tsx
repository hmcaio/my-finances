import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { server } from '../../../mocks/server'
import type { InvestmentProduct } from '../../../api/investments/products/investmentProducts'
import { renderWithQueryClient } from '../../../test/utils/renderWithQueryClient'
import { toggleOptions } from '../../../test/utils/testUtils'
import { DividendHistorySection } from './DividendHistorySection'
import { pickerInput, setPicker, shownAs } from '../../../test/utils/pickers'

const fii = (id: string, ticker: string) => ({ id, ticker, name: ticker }) as InvestmentProduct

const PRODUCTS = [
  fii('iprod-knri11', 'KNRI11'),
  fii('iprod-hglg11', 'HGLG11'),
  fii('iprod-xplg11', 'XPLG11'),
]

/** The seed dividends' dates as the history table shows them in `en`. */
const january = 'Jan 15, 2026'
const february = 'Feb 15, 2026'

/** The query strings of the list and the two totals requests, in order. */
const listRequests: URLSearchParams[] = []
const totalsRequests: URLSearchParams[] = []

function render() {
  return renderWithQueryClient(<DividendHistorySection fiiProducts={PRODUCTS} />)
}

const monthField = () => pickerInput('Dividend month')

/** The `from`..`to` (and tickers) of the newest list request. */
function lastListRequest() {
  const params = listRequests.at(-1)!
  return {
    from: params.get('from'),
    to: params.get('to'),
    productIds: params.getAll('productId'),
  }
}

describe('DividendHistorySection (issue #325)', () => {
  beforeEach(() => {
    listRequests.length = 0
    totalsRequests.length = 0
    // Passive: returns nothing, so the default handlers still answer.
    server.use(
      http.get('/api/fii/dividends', ({ request }) => {
        listRequests.push(new URL(request.url).searchParams)
      }),
      http.get('/api/fii/dividends/totals', ({ request }) => {
        totalsRequests.push(new URL(request.url).searchParams)
      }),
    )
    // 23:30 on 31 January in UTC-3 is already February in UTC: the default is the local month.
    vi.stubEnv('TZ', 'America/Sao_Paulo')
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 0, 31, 23, 30))
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
  })

  it.each([
    { locale: 'en', day: 'Jan 15, 2026', month: 'January 2026' },
    { locale: 'pt-BR', day: '15 de jan. de 2026', month: 'janeiro de 2026' },
  ])('shows dates and months in $locale (issue #359)', async ({ locale, day, month }) => {
    localStorage.setItem('my-finances:locale', locale)
    render()

    expect(await screen.findByRole('cell', { name: day })).toBeInTheDocument()
    expect(await screen.findByRole('cell', { name: month })).toBeInTheDocument()
  })

  it('opens on the current local month and moves a month with the arrows', async () => {
    const user = userEvent.setup({ delay: null })
    render()

    expect(monthField()).toHaveValue(shownAs('2026-01'))
    expect(await screen.findByText(january)).toBeInTheDocument()
    expect(screen.queryByText(february)).not.toBeInTheDocument()
    expect(lastListRequest()).toEqual({ from: '2026-01-01', to: '2026-01-31', productIds: [] })

    await user.click(screen.getByRole('button', { name: 'Next dividend month' }))

    expect(monthField()).toHaveValue(shownAs('2026-02'))
    expect(await screen.findByText(february)).toBeInTheDocument()
    expect(screen.queryByText(january)).not.toBeInTheDocument()
    expect(lastListRequest()).toEqual({ from: '2026-02-01', to: '2026-02-28', productIds: [] })
    await waitFor(() => expect(totalsRequests.at(-1)!.get('from')).toBe('2026-02-01'))

    await user.click(screen.getByRole('button', { name: 'Previous dividend month' }))
    await user.click(screen.getByRole('button', { name: 'Previous dividend month' }))

    expect(monthField()).toHaveValue(shownAs('2025-12'))
    expect(await screen.findByText('No dividends in this period.')).toBeInTheDocument()
  })

  it('offers a custom range prefilled with the month, and all time by clearing the dates', async () => {
    const user = userEvent.setup({ delay: null })
    render()
    await screen.findByText(january)

    await user.click(screen.getByRole('button', { name: 'Range' }))

    expect(pickerInput('From')).toHaveValue(shownAs('2026-01-01'))
    expect(pickerInput('To')).toHaveValue(shownAs('2026-01-31'))

    setPicker('From', '')
    setPicker('To', '')

    expect(await screen.findByText(february)).toBeInTheDocument()
    expect(screen.getByText(january)).toBeInTheDocument()
    expect(lastListRequest()).toEqual({ from: null, to: null, productIds: [] })

    await user.click(screen.getByRole('button', { name: 'Month' }))

    expect(monthField()).toHaveValue(shownAs('2026-01'))
  })

  it('filters the list by several tickers, leaving the totals on the period alone', async () => {
    const user = userEvent.setup({ delay: null })
    render()
    await screen.findByText(january)
    await user.click(screen.getByRole('button', { name: 'Range' }))
    setPicker('From', '')
    setPicker('To', '')
    await screen.findByText(february)

    await toggleOptions(user, 'Ticker', 'KNRI11', 'XPLG11')

    expect(await screen.findByText(january)).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByText(february)).not.toBeInTheDocument())
    expect(lastListRequest().productIds).toEqual(['iprod-knri11', 'iprod-xplg11'])
    expect(screen.getByRole('combobox', { name: 'Ticker' })).toHaveTextContent('2 tickers')
    expect(totalsRequests.every((params) => !params.has('productId'))).toBe(true)

    await toggleOptions(user, 'Ticker', 'All tickers')

    expect(await screen.findByText(february)).toBeInTheDocument()
    expect(lastListRequest().productIds).toEqual([])
  })
})
