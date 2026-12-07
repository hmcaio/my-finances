import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { server } from '../../../mocks/server'
import { netWorthChangeHandler, netWorthFromZeroHandler } from '../../../mocks/handlers/netWorth'
import { seedPendingRecurringOccurrences } from '../../../mocks/handlers/recurringTemplates'
import { renderWithRouter } from '../../../test/utils/testUtils'
import { KeyFigureTiles } from './KeyFigureTiles'

const tile = (name: string) => screen.findByRole('group', { name })

describe('KeyFigureTiles', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 6, 12))
  })
  afterEach(() => vi.useRealTimers())

  it('shows net worth with its change against the compared month', async () => {
    renderWithRouter(<KeyFigureTiles />)

    const netWorth = await tile('Net worth')
    await waitFor(() => expect(netWorth).toHaveTextContent('▲ 800.00 (+88.9%) vs July'))
    expect(within(netWorth).getByRole('img', { name: 'Up' })).toBeInTheDocument()
  })

  it('points down for a fall, with a signed percentage', async () => {
    server.use(netWorthChangeHandler({ comparedTo: '2026-11-30', amount: -120, percent: -4.5 }))
    renderWithRouter(<KeyFigureTiles />)

    const netWorth = await tile('Net worth')
    await waitFor(() => expect(netWorth).toHaveTextContent('▼ 120.00 (−4.5%) vs November'))
    expect(within(netWorth).getByRole('img', { name: 'Down' })).toBeInTheDocument()
  })

  it('gives the amount alone when there is no percentage', async () => {
    server.use(netWorthFromZeroHandler)
    renderWithRouter(<KeyFigureTiles />)

    const netWorth = await tile('Net worth')
    await waitFor(() => expect(netWorth).toHaveTextContent(/▲ [\d.,]+ vs July/))
    expect(netWorth).not.toHaveTextContent('%')
  })

  it('has no change line when there is no change', async () => {
    server.use(netWorthChangeHandler(null))
    renderWithRouter(<KeyFigureTiles />)

    const netWorth = await tile('Net worth')
    await waitFor(() => expect(netWorth).toHaveTextContent(/\d\.\d\d/))
    expect(netWorth).not.toHaveTextContent('vs')
    expect(within(netWorth).queryByRole('img')).not.toBeInTheDocument()
  })

  it('takes income, expense and net from the ledger summary of the current month', async () => {
    const asked: string[] = []
    server.use(
      http.get('/api/ledger/summary', ({ request }) => {
        asked.push(new URL(request.url).search)
        return HttpResponse.json({ income: 8500, expense: 954.72, net: 7545.28 })
      }),
    )
    renderWithRouter(<KeyFigureTiles />)

    const income = await tile('Income this month')
    await waitFor(() => expect(income).toHaveTextContent('+ 8,500.00'))
    expect(income).toHaveTextContent('December')
    expect(await tile('Expense this month')).toHaveTextContent('− 954.72')
    const net = await tile('Net this month')
    expect(net).toHaveTextContent('+ 7,545.28')
    expect(net).toHaveTextContent('Transfers not counted')
    expect(asked).toEqual(['?dateFrom=2026-12-01&dateTo=2026-12-31'])
  })

  it('counts what waits to be confirmed and links the tile to Recurring', async () => {
    server.use(
      http.get('/api/recurring-templates/pending', () =>
        HttpResponse.json([
          ...seedPendingRecurringOccurrences,
          { ...seedPendingRecurringOccurrences[0], id: 'pending-2' },
        ]),
      ),
    )
    renderWithRouter(<KeyFigureTiles />)

    const waiting = await screen.findByRole('link', { name: /Waiting to confirm/ })
    await waitFor(() => expect(waiting).toHaveTextContent('2'))
    expect(waiting).toHaveTextContent('Review recurring →')
    expect(waiting).toHaveAttribute('href', '/recurring')
  })

  it('says what failed and reloads it', async () => {
    server.use(
      http.get('/api/ledger/summary', () => new HttpResponse(null, { status: 500 }), {
        once: true,
      }),
    )
    const user = userEvent.setup({ delay: null })
    renderWithRouter(<KeyFigureTiles />)

    expect(await screen.findByText(/Could not load data/)).toBeInTheDocument()
    expect(await tile('Income this month')).toHaveTextContent('—')
    await user.click(screen.getByRole('button', { name: 'Retry' }))

    await waitFor(() => expect(screen.queryByText(/Could not load data/)).not.toBeInTheDocument())
  })
})
