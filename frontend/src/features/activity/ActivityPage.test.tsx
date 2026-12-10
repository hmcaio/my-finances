import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { server } from '../../mocks/server'
import { seedAuditLogEntries } from '../../mocks/handlers/auditLog'
import { renderWithQueryClient } from '../../test/utils/renderWithQueryClient'
import { ActivityPage } from './ActivityPage'
import { pickerInput, shownAs, typePicker } from '../../test/utils/pickers'

/** A day's card, named by its header; the year shows only when it is not this one. */
function findDay(day: RegExp) {
  return screen.findByRole('region', { name: day })
}

const MARCH_16 = /Monday, March 16/
const MARCH_15 = /Sunday, March 15/

function queryDay(day: RegExp) {
  return screen.queryByRole('region', { name: day })
}

/** The entry carrying `text`, with its own time, chips and button. */
async function entryOf(text: string) {
  return within((await screen.findByText(text)).closest('li') as HTMLElement)
}

describe('ActivityPage', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('renders seeded entries grouped under day headers, newest first', async () => {
    renderWithQueryClient(<ActivityPage />)

    await findDay(MARCH_16)
    const headings = screen.getAllByRole('heading', { level: 2 })
    expect(headings[0]).toHaveTextContent(MARCH_16)
    expect(headings[1]).toHaveTextContent(MARCH_15)
    const first = within(screen.getByRole('region', { name: MARCH_16 }))
    expect(first.getAllByRole('listitem')).toHaveLength(3)
  })

  it("calls today's group today, in the viewer's time zone", async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    // Late evening in the pinned America/Sao_Paulo zone, already the 17th in UTC.
    vi.setSystemTime(new Date('2026-03-17T01:30:00Z'))
    renderWithQueryClient(<ActivityPage />)

    expect(await findDay(/^Today · Monday, March 16$/)).toBeInTheDocument()
    expect(await findDay(/^Sunday, March 15$/)).toBeInTheDocument()
  })

  it('shows an entry with its time, action, entity type, label and origin', async () => {
    renderWithQueryClient(<ActivityPage />)

    const entry = await entryOf('Weekly groceries')
    // 14:30Z in the pinned America/Sao_Paulo zone.
    expect(entry.getByText('11:30 AM')).toBeInTheDocument()
    expect(entry.getByText('Update')).toBeInTheDocument()
    expect(entry.getByText('Transaction')).toBeInTheDocument()
    expect(entry.getByText('You')).toBeInTheDocument()
    expect((await entryOf('Rent')).getByText('App')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('expands an Update entry to its before and after values', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<ActivityPage />)
    const entry = await entryOf('Weekly groceries')

    await user.click(entry.getByRole('button', { name: 'Expand details' }))

    const changes = within(await screen.findByRole('list', { name: 'Changes for Transaction' }))
    expect(changes.getByRole('listitem')).toHaveTextContent(/^Amount\s*42\.50\s*→\s*to\s*50\.00$/)
  })

  it('keeps the day groups of each page right when a day spans a page boundary', async () => {
    const entry = (id: string, occurredAt: string) => ({
      ...baseEntry,
      id,
      entityLabel: id,
      occurredAt,
    })
    const pages = [
      [entry('first', '2026-03-16T15:00:00Z'), entry('second', '2026-03-15T15:00:00Z')],
      [entry('third', '2026-03-15T12:00:00Z'), entry('fourth', '2026-03-14T12:00:00Z')],
    ]
    server.use(
      http.get('/api/audit-log', ({ request }) => {
        const number = Number(new URL(request.url).searchParams.get('page'))
        return HttpResponse.json({
          content: pages[number],
          page: { size: 20, number, totalElements: 4, totalPages: 2 },
        })
      }),
    )
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<ActivityPage />)
    expect(within(await findDay(MARCH_15)).getByText('second')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /next/i }))

    await screen.findByText('third')
    const day = within(screen.getByRole('region', { name: MARCH_15 }))
    expect(day.getByText('third')).toBeInTheDocument()
    expect(day.getAllByRole('listitem')).toHaveLength(1)
    expect(queryDay(MARCH_16)).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: /March 14/ })).toBeInTheDocument()
  })

  it('shows each entry label, falling back to the entity type when there is no label', async () => {
    server.use(
      http.get('/api/audit-log', () =>
        HttpResponse.json({
          content: [
            {
              id: 'audit-no-label',
              occurredAt: '2026-03-16T14:30:00Z',
              entityType: 'INVESTMENT_HOLDING',
              entityId: 'holding-1',
              entityLabel: null,
              action: 'CREATE',
              origin: 'USER',
              changes: { productId: { from: null, to: 'prod-1' } },
              requestId: null,
            },
          ],
          page: { size: 20, number: 0, totalElements: 1, totalPages: 1 },
        }),
      ),
    )
    renderWithQueryClient(<ActivityPage />)

    expect(await screen.findByText('Investment holding')).toBeInTheDocument()
  })

  it('expands a row to show its field-by-field diff, and collapses it again', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<ActivityPage />)

    await findDay(MARCH_16)
    expect(screen.queryByText('Amount')).not.toBeInTheDocument()

    await user.click(screen.getAllByRole('button', { name: 'Expand details' })[0])

    expect(await screen.findByText('Amount')).toBeInTheDocument()
    expect(screen.getByText('42.50')).toBeInTheDocument()
    expect(screen.getByText('50.00')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Collapse details' }))
    // Collapse animates out, then unmounts the content.
    await waitFor(() => expect(screen.queryByText('Amount')).not.toBeInTheDocument())
  })

  it('filters by action', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<ActivityPage />)
    await findDay(MARCH_16)

    await user.click(screen.getByRole('combobox', { name: 'Action filter' }))
    await user.click(await screen.findByRole('option', { name: 'Create' }))

    expect(await findDay(MARCH_15)).toBeInTheDocument()
    expect(queryDay(MARCH_16)).not.toBeInTheDocument()
  })

  it('filters by origin', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<ActivityPage />)
    await findDay(MARCH_16)

    await user.click(screen.getByRole('combobox', { name: 'Origin filter' }))
    await user.click(await screen.findByRole('option', { name: 'App' }))

    const row = await screen.findByText('Rent')
    expect(row).toBeInTheDocument()
    expect(screen.queryByText('Weekly groceries')).not.toBeInTheDocument()
  })

  it('clears every filter via "Clear filters"', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<ActivityPage />)
    await findDay(MARCH_16)

    await user.click(screen.getByRole('combobox', { name: 'Action filter' }))
    await user.click(await screen.findByRole('option', { name: 'Create' }))
    await waitFor(() => expect(queryDay(MARCH_16)).not.toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Clear filters' }))

    expect(await findDay(MARCH_16)).toBeInTheDocument()
  })

  it('shows a loading skeleton only when the first fetch is slow, then the entries', async () => {
    server.use(
      http.get('/api/audit-log', async () => {
        await delay(400)
        return HttpResponse.json({
          content: seedAuditLogEntries,
          page: { size: 20, number: 0, totalElements: seedAuditLogEntries.length, totalPages: 1 },
        })
      }),
    )
    renderWithQueryClient(<ActivityPage />)

    expect(queryDay(MARCH_16)).not.toBeInTheDocument()
    expect(await findDay(MARCH_16)).toBeInTheDocument()
  })

  it('shows a failure notice with Retry after a failed first fetch', async () => {
    server.use(http.get('/api/audit-log', () => new HttpResponse(null, { status: 500 })))
    renderWithQueryClient(<ActivityPage />)

    expect(await screen.findByText(/Could not load data/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument()
  })

  it('shows an empty-state message when there is no activity', async () => {
    server.use(
      http.get('/api/audit-log', () =>
        HttpResponse.json({
          content: [],
          page: { size: 20, number: 0, totalElements: 0, totalPages: 1 },
        }),
      ),
    )
    renderWithQueryClient(<ActivityPage />)

    expect(await screen.findByText('No activity found.')).toBeInTheDocument()
  })
})

describe('ActivityPage reference values', () => {
  it('shows a resolved reference by its label, and falls back to the id with no label', async () => {
    server.use(
      http.get('/api/audit-log', () =>
        HttpResponse.json({
          content: [
            {
              id: 'audit-reference',
              occurredAt: '2026-03-16T14:30:00Z',
              entityType: 'ACCOUNT',
              entityId: 'account-9',
              entityLabel: 'Checking',
              action: 'UPDATE',
              origin: 'USER',
              changes: {
                institutionId: {
                  from: { id: 'f892b930-3956-4a1f-8b2f-c1f2acfdf1d4', label: 'Nubank' },
                  to: { id: 'f892b930-3956-4a1f-8b2f-c1f2acfdf1d5', label: null },
                },
              },
              requestId: null,
            },
          ],
          page: { size: 20, number: 0, totalElements: 1, totalPages: 1 },
        }),
      ),
    )
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<ActivityPage />)

    await user.click(await screen.findByRole('button', { name: 'Expand details' }))

    expect(await screen.findByText('Nubank')).toBeInTheDocument()
    expect(screen.queryByText(/f892b930-3956-4a1f-8b2f-c1f2acfdf1d4/)).not.toBeInTheDocument()
    expect(screen.getByText('f892b930-3956-4a1f-8b2f-c1f2acfdf1d5')).toBeInTheDocument()
  })

  it('does not list the budget id, and names the budget row by its category', async () => {
    const set = (to: unknown) => ({ from: null, to })
    serveEntries([
      {
        ...baseEntry,
        entityType: 'BUDGET',
        entityLabel: 'Pets',
        action: 'CREATE',
        changes: {
          budgetId: set('f892b930-3956-4a1f-8b2f-c1f2acfdf1d6'),
          monthlyCap: set(750),
        },
      },
    ])
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<ActivityPage />)

    await user.click((await entryOf('Pets')).getByRole('button', { name: 'Expand details' }))

    const changes = within(await screen.findByRole('list', { name: 'Changes for Budget' }))
    expect(changes.getByRole('listitem')).toHaveTextContent(/^Monthly cap.*750\.00$/)
  })
})

describe('ActivityPage field labels', () => {
  it('shows a friendly label for a known field and falls back to the raw name for an unknown one', async () => {
    server.use(
      http.get('/api/audit-log', () =>
        HttpResponse.json({
          content: [
            {
              id: 'audit-custom',
              occurredAt: '2026-03-16T14:30:00Z',
              entityType: 'TRANSACTION',
              entityId: 'txn-9',
              entityLabel: 'Custom entry',
              action: 'UPDATE',
              origin: 'USER',
              changes: {
                amount: { from: 10, to: 20 },
                someFutureField: { from: 'a', to: 'b' },
              },
              requestId: null,
            },
          ],
          page: { size: 20, number: 0, totalElements: 1, totalPages: 1 },
        }),
      ),
    )
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<ActivityPage />)

    await user.click(await screen.findByRole('button', { name: 'Expand details' }))

    expect(await screen.findByText('Amount')).toBeInTheDocument()
    expect(screen.getByText('someFutureField')).toBeInTheDocument()
  })
})

describe('ActivityPage opening position entries (F038)', () => {
  const entries = ['CREATE', 'UPDATE', 'DELETE'].map((action, i) => ({
    id: `audit-open-${i}`,
    occurredAt: `2026-03-16T1${i}:00:00Z`,
    entityType: 'INVESTMENT_OPENING_POSITION',
    entityId: 'iopen-1',
    entityLabel: null,
    action,
    origin: 'USER',
    changes:
      action === 'UPDATE'
        ? { quantity: { from: 40, to: 50 } }
        : { asOfDate: { from: null, to: '2026-03-01' }, unitPrice: { from: null, to: 150 } },
    requestId: null,
  }))

  function useEntries() {
    server.use(
      http.get('/api/audit-log', () =>
        HttpResponse.json({
          content: entries,
          page: { size: 20, number: 0, totalElements: 3, totalPages: 1 },
        }),
      ),
    )
  }

  it('lists create, update and delete entries with a readable type and field labels in English', async () => {
    useEntries()
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<ActivityPage />)

    expect(await screen.findAllByText('Investment opening position')).toHaveLength(3)
    await user.click(screen.getAllByRole('button', { name: 'Expand details' })[0])
    expect(await screen.findByText('As of')).toBeInTheDocument()
    expect(screen.getByText('Unit price')).toBeInTheDocument()
  })

  it('and in Brazilian Portuguese', async () => {
    useEntries()
    localStorage.setItem('my-finances:locale', 'pt-BR')
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<ActivityPage />)

    expect(await screen.findAllByText('Posição inicial de investimento')).toHaveLength(3)
    await user.click(screen.getAllByRole('button', { name: /Expandir detalhes/ })[0])
    expect(await screen.findByText('Preço unitário')).toBeInTheDocument()
  })

  it('offers the type in the entity type filter', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<ActivityPage />)
    await findDay(MARCH_16)

    await user.click(screen.getByRole('combobox', { name: 'Entity type filter' }))

    expect(
      await screen.findByRole('option', { name: 'Investment opening position' }),
    ).toBeInTheDocument()
  })
})

/** Serves one page holding exactly `content` for `GET /api/audit-log`. */
function serveEntries(content: object[]) {
  server.use(
    http.get('/api/audit-log', () =>
      HttpResponse.json({
        content,
        page: { size: 20, number: 0, totalElements: content.length, totalPages: 1 },
      }),
    ),
  )
}

const baseEntry = {
  id: 'audit-x',
  occurredAt: '2026-03-16T14:30:00Z',
  entityType: 'ACCOUNT',
  entityId: 'acct-x',
  entityLabel: 'Checking',
  action: 'UPDATE',
  origin: 'USER',
  changes: { active: { from: true, to: false } },
  requestId: null,
}

describe('ActivityPage entry rendering', () => {
  it("formats each field of a new goal's diff for that field", async () => {
    const user = userEvent.setup({ delay: null })
    const set = (to: unknown) => ({ from: null, to })
    serveEntries([
      {
        ...baseEntry,
        entityType: 'GOAL',
        entityLabel: 'House',
        action: 'CREATE',
        changes: {
          targetAmount: set(90000000),
          targetDate: set('2030-03-16'),
          status: set('ACTIVE'),
        },
      },
    ])
    renderWithQueryClient(<ActivityPage />)

    await user.click((await entryOf('House')).getByRole('button', { name: 'Expand details' }))

    const changes = within(await screen.findByRole('list', { name: 'Changes for Goal' }))
    const rows = changes.getAllByRole('listitem')
    expect(rows[0]).toHaveTextContent('90,000,000.00')
    expect(rows[1]).toHaveTextContent('March 16, 2030')
    expect(rows[2]).toHaveTextContent('Active')
    expect(rows[2]).not.toHaveTextContent('ACTIVE')
  })

  it('names an entry without a label by its entity type alone', async () => {
    serveEntries([{ ...baseEntry, entityLabel: null }])
    renderWithQueryClient(<ActivityPage />)

    const entry = await entryOf('Account')
    expect(entry.queryByText('·')).not.toBeInTheDocument()
  })

  it('toggles the diff by clicking the row, and the expand button toggles it exactly once', async () => {
    const user = userEvent.setup({ delay: null })
    serveEntries([baseEntry])
    renderWithQueryClient(<ActivityPage />)
    const changes = () => screen.queryByRole('list', { name: 'Changes for Account' })

    await user.click(await screen.findByText('Checking'))
    await waitFor(() => expect(changes()).toBeInTheDocument())
    await user.click(screen.getByRole('button', { name: 'Collapse details' }))
    // Collapse animates out, then unmounts the content.
    await waitFor(() => expect(changes()).not.toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Expand details' }))
    expect(screen.getByRole('button', { name: 'Collapse details' })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
    await waitFor(() => expect(changes()).toBeInTheDocument())
  })
})

describe('ActivityPage diff values', () => {
  async function expandOnly(changes: object) {
    serveEntries([{ ...baseEntry, changes }])
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<ActivityPage />)
    await user.click(await screen.findByRole('button', { name: 'Expand details' }))
  }

  it('formats null as a dash, booleans as Yes/No, integers as-is, decimals to 2 places, objects as JSON', async () => {
    await expandOnly({
      name: { from: null, to: 'Checking' },
      active: { from: true, to: false },
      amount: { from: 3, to: 1234.5 },
      extra: { from: { a: 1 }, to: 'text' },
    })

    expect(await screen.findByText('Yes')).toBeInTheDocument()
    expect(screen.getByText('No')).toBeInTheDocument()
    expect(screen.getByText('—')).toBeInTheDocument()
    expect(screen.getByText('3')).toBeInTheDocument()
    expect(screen.getByText('1,234.50')).toBeInTheDocument()
    expect(screen.getByText('{"a":1}')).toBeInTheDocument()
    expect(screen.getByText('text')).toBeInTheDocument()
  })

  it('says there are no field changes for an entry with an empty diff', async () => {
    await expandOnly({})

    expect(await screen.findByText('No field changes recorded.')).toBeInTheDocument()
  })
})

describe('ActivityPage filters sent to the API', () => {
  function captureQueries() {
    const queries: URLSearchParams[] = []
    server.use(
      http.get('/api/audit-log', ({ request }) => {
        queries.push(new URL(request.url).searchParams)
        return HttpResponse.json({
          content: seedAuditLogEntries,
          page: { size: 20, number: 0, totalElements: seedAuditLogEntries.length, totalPages: 1 },
        })
      }),
    )
    return queries
  }

  it('sends the date range as local start and end of day instants (pinned America/Sao_Paulo)', async () => {
    const queries = captureQueries()
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<ActivityPage />)
    await findDay(MARCH_16)

    await typePicker(user, 'From', '2026-03-16')
    await typePicker(user, 'To', '2026-03-16')

    await waitFor(() => {
      const last = queries.at(-1)!
      expect(last.get('from')).toBe('2026-03-16T03:00:00.000Z')
      expect(last.get('to')).toBe('2026-03-17T02:59:59.999Z')
    })
    expect(pickerInput('From')).toHaveValue(shownAs('2026-03-16'))
    expect(pickerInput('To')).toHaveValue(shownAs('2026-03-16'))
  })

  it('sends the chosen entity type', async () => {
    const queries = captureQueries()
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<ActivityPage />)
    await findDay(MARCH_16)

    await user.click(screen.getByRole('combobox', { name: 'Entity type filter' }))
    await user.click(await screen.findByRole('option', { name: 'Budget' }))

    await waitFor(() => expect(queries.at(-1)!.get('entityType')).toBe('BUDGET'))
  })
})
