import { describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { server } from '../../../mocks/server'
import { seedFiiComparison } from '../../../mocks/handlers/fiiAllocation'
import { expectLoadStates } from '../../../test/contracts/loadStates'
import { renderWithQueryClient } from '../../../test/utils/renderWithQueryClient'
import { currentMonth } from '../../../utils/localDate'
import { FiiAllocationComparison } from './FiiAllocationComparison'

const MONTH = currentMonth()

async function rows() {
  const list = await screen.findByRole('list', { name: 'Actual versus planned allocation' })
  return within(list).getAllByRole('listitem')
}

/** A row's name, its two bars' accessible names and the difference text. */
function read(row: HTMLElement) {
  const cell = within(row)
  return [
    row.querySelector('[data-label]')?.textContent,
    ...cell.getAllByRole('img').map((bar) => bar.getAttribute('aria-label')),
    row.querySelector('[data-difference]')?.textContent,
  ]
}

describe('FiiAllocationComparison', () => {
  it('draws one actual and one planned bar per row, with the difference from the API', async () => {
    renderWithQueryClient(<FiiAllocationComparison month={MONTH} />)

    expect((await rows()).map(read)).toEqual([
      ['Shopping Malls', 'Actual 68.6%', 'Planned 55.0%', '+13.6 pp'],
      ['Logistica', 'Actual 31.4%', 'Planned 35.0%', '−3.6 pp'],
      // Only in the plan.
      ['Hotels', 'Actual 0.0%', 'Planned 10.0%', '−10.0 pp'],
    ])
  })

  it.each([
    { locale: 'en', names: ['Shopping Malls', 'Logistics', 'No segment'] },
    { locale: 'pt-BR', names: ['Shoppings', 'Logística', 'Sem segmento'] },
  ])(
    'shows seeded segment names and the unsegmented bucket in $locale (issue #379)',
    async ({ locale, names }) => {
      localStorage.setItem('my-finances:locale', locale)
      server.use(
        http.get('/api/fii/allocation/comparison', () =>
          HttpResponse.json([
            { ...seedFiiComparison.SEGMENT[0], label: 'Shoppings' },
            { ...seedFiiComparison.SEGMENT[1], label: 'Logística' },
            { ...seedFiiComparison.SEGMENT[2], key: null, label: 'No segment' },
          ]),
        ),
      )
      renderWithQueryClient(<FiiAllocationComparison month={MONTH} />)

      expect((await screen.findAllByRole('listitem')).map((row) => read(row)[0])).toEqual(names)
    },
  )

  it('orders rows with the same share by the name on screen', async () => {
    const tied = { ...seedFiiComparison.SEGMENT[0], actualPercent: 50, plannedPercent: 50 }
    server.use(
      http.get('/api/fii/allocation/comparison', () =>
        // The backend breaks the tie on the stored name: Desenvolvimento before Lajes Corporativas.
        HttpResponse.json([
          { ...tied, key: 'a', label: 'Desenvolvimento' },
          { ...tied, key: 'b', label: 'Lajes Corporativas' },
        ]),
      ),
    )
    renderWithQueryClient(<FiiAllocationComparison month={MONTH} />)

    expect((await rows()).map((row) => read(row)[0])).toEqual(['Corporate Offices', 'Development'])
  })

  it('takes the difference as sent rather than subtracting the two shares', async () => {
    server.use(
      http.get('/api/fii/allocation/comparison', () =>
        HttpResponse.json([{ ...seedFiiComparison.SEGMENT[0], differencePoints: 0 }]),
      ),
    )
    renderWithQueryClient(<FiiAllocationComparison month={MONTH} />)

    expect(read((await rows())[0])[3]).toBe('0.0 pp')
  })

  it('switches between segments and tickers', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<FiiAllocationComparison month={MONTH} />)
    await rows()
    expect(screen.getByRole('button', { name: 'Segment' })).toHaveAttribute('aria-pressed', 'true')

    await user.click(screen.getByRole('button', { name: 'Ticker' }))

    expect(await screen.findByText('KNRI11')).toBeInTheDocument()
    expect((await rows()).map((row) => read(row)[0])).toEqual(['KNRI11', 'HGLG11'])
    expect(screen.queryByText('Shopping Malls')).not.toBeInTheDocument()
  })

  it('asks for the shown month', async () => {
    let asked: Record<string, string> = {}
    server.use(
      http.get('/api/fii/allocation/comparison', ({ request }) => {
        asked = Object.fromEntries(new URL(request.url).searchParams)
        return HttpResponse.json(seedFiiComparison.SEGMENT)
      }),
    )
    renderWithQueryClient(<FiiAllocationComparison month="2026-03" />)
    await rows()

    expect(asked).toEqual({ groupBy: 'SEGMENT', month: '2026-03' })
  })

  it('says so when there is neither an allocation nor a plan', async () => {
    server.use(http.get('/api/fii/allocation/comparison', () => HttpResponse.json([])))
    renderWithQueryClient(<FiiAllocationComparison month={MONTH} />)

    expect(await screen.findByText('Nothing to compare yet.')).toBeInTheDocument()
    expect(
      screen.queryByRole('list', { name: 'Actual versus planned allocation' }),
    ).not.toBeInTheDocument()
  })

  it('holds a minimum height, message centred, when there is nothing to compare (issue #394)', async () => {
    server.use(http.get('/api/fii/allocation/comparison', () => HttpResponse.json([])))
    renderWithQueryClient(<FiiAllocationComparison month={MONTH} />)

    expect((await screen.findByText('Nothing to compare yet.')).parentElement).toHaveStyle({
      minHeight: '160px',
    })
  })

  it('keeps the previous bars on screen, with no skeleton, while another month loads (issue #394)', async () => {
    let release = () => {}
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    server.use(
      http.get('/api/fii/allocation/comparison', async ({ request }) => {
        if (new URL(request.url).searchParams.get('month') === '2026-03') await gate
        return HttpResponse.json(seedFiiComparison.SEGMENT)
      }),
    )
    const { rerender } = renderWithQueryClient(<FiiAllocationComparison month={MONTH} />)
    await rows()

    rerender(<FiiAllocationComparison month="2026-03" />)
    // Past the 150 ms that holds a skeleton back.
    await new Promise((resolve) => setTimeout(resolve, 300))

    expect(screen.getByRole('list', { name: 'Actual versus planned allocation' })).toBeVisible()
    expect(screen.queryByText('Loading…')).not.toBeInTheDocument()
    release()
  })

  describe('load states', () => {
    expectLoadStates({
      render: () => renderWithQueryClient(<FiiAllocationComparison month={MONTH} />),
      url: '/api/fii/allocation/comparison',
      successBody: seedFiiComparison.SEGMENT,
      loadedText: 'Shopping Malls',
    })
  })
})
