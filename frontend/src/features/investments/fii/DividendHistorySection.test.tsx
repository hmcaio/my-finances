import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { server } from '../../../mocks/server'
import { seedDividends } from '../../../mocks/handlers/fiiDividends'
import type { InvestmentProduct } from '../../../api/investments/products/investmentProducts'
import { renderWithQueryClient } from '../../../test/utils/renderWithQueryClient'
import { toggleOptions } from '../../../test/utils/testUtils'
import { DividendHistorySection } from './DividendHistorySection'

const fii = (id: string, ticker: string) => ({ id, ticker, name: ticker }) as InvestmentProduct

const PRODUCTS = [
  fii('iprod-knri11', 'KNRI11'),
  fii('iprod-hglg11', 'HGLG11'),
  fii('iprod-xplg11', 'XPLG11'),
]

const [january, february] = seedDividends

/** The query strings of the list and the two totals requests, in order. */
const listRequests: URLSearchParams[] = []
const totalsRequests: URLSearchParams[] = []

function render() {
  return renderWithQueryClient(<DividendHistorySection fiiProducts={PRODUCTS} />)
}

const monthField = () => screen.getByLabelText('Dividend month')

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

  it('opens on the current local month and moves a month with the arrows', async () => {
    const user = userEvent.setup({ delay: null })
    render()

    expect(monthField()).toHaveValue('2026-01')
    expect(await screen.findByText(january.date)).toBeInTheDocument()
    expect(screen.queryByText(february.date)).not.toBeInTheDocument()
    expect(lastListRequest()).toEqual({ from: '2026-01-01', to: '2026-01-31', productIds: [] })

    await user.click(screen.getByRole('button', { name: 'Next month' }))

    expect(monthField()).toHaveValue('2026-02')
    expect(await screen.findByText(february.date)).toBeInTheDocument()
    expect(screen.queryByText(january.date)).not.toBeInTheDocument()
    expect(lastListRequest()).toEqual({ from: '2026-02-01', to: '2026-02-28', productIds: [] })
    await waitFor(() => expect(totalsRequests.at(-1)!.get('from')).toBe('2026-02-01'))

    await user.click(screen.getByRole('button', { name: 'Previous month' }))
    await user.click(screen.getByRole('button', { name: 'Previous month' }))

    expect(monthField()).toHaveValue('2025-12')
    expect(await screen.findByText('No dividends in this period.')).toBeInTheDocument()
  })

  it('offers a custom range prefilled with the month, and all time by clearing the dates', async () => {
    const user = userEvent.setup({ delay: null })
    render()
    await screen.findByText(january.date)

    await user.click(screen.getByRole('button', { name: 'Range' }))

    expect(screen.getByLabelText('From')).toHaveValue('2026-01-01')
    expect(screen.getByLabelText('To')).toHaveValue('2026-01-31')

    fireEvent.change(screen.getByLabelText('From'), { target: { value: '' } })
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '' } })

    expect(await screen.findByText(february.date)).toBeInTheDocument()
    expect(screen.getByText(january.date)).toBeInTheDocument()
    expect(lastListRequest()).toEqual({ from: null, to: null, productIds: [] })

    await user.click(screen.getByRole('button', { name: 'Month' }))

    expect(monthField()).toHaveValue('2026-01')
  })

  it('filters the list by several tickers, leaving the totals on the period alone', async () => {
    const user = userEvent.setup({ delay: null })
    render()
    await screen.findByText(january.date)
    await user.click(screen.getByRole('button', { name: 'Range' }))
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '' } })
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '' } })
    await screen.findByText(february.date)

    await toggleOptions(user, 'Ticker', 'KNRI11', 'XPLG11')

    expect(await screen.findByText(january.date)).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByText(february.date)).not.toBeInTheDocument())
    expect(lastListRequest().productIds).toEqual(['iprod-knri11', 'iprod-xplg11'])
    expect(screen.getByRole('combobox', { name: 'Ticker' })).toHaveTextContent('2 tickers')
    expect(totalsRequests.every((params) => !params.has('productId'))).toBe(true)

    await toggleOptions(user, 'Ticker', 'All tickers')

    expect(await screen.findByText(february.date)).toBeInTheDocument()
    expect(lastListRequest().productIds).toEqual([])
  })
})
