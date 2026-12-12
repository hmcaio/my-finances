import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { server } from '../../mocks/server'
import {
  seedCategories,
  seedGroceriesCategory,
  seedSalaryCategory,
} from '../../mocks/handlers/categories'
import {
  budgetCreateConflictHandler,
  budgetReportWithNoCapHandler,
  seedBudgetReport,
  seedBudgets,
  seedGroceriesBudget,
} from '../../mocks/handlers/budgets'
import { resolveErrorMessage } from '../../test/utils/errorMessages'
import { expectLoadStates } from '../../test/contracts/loadStates'
import { restoreViewport, setViewportWidth, VIEWPORT } from '../../test/utils/viewport'
import { BudgetsPage } from './BudgetsPage'
import { renderWithQueryClient } from '../../test/utils/renderWithQueryClient'
import { pickerInput, shownAs } from '../../test/utils/pickers'

const groceries = seedGroceriesCategory.name
const emptyReport = { lines: [], totals: { cap: 0, actual: 0, remaining: 0 } }

async function findLine(name: string = groceries) {
  const list = await screen.findByRole('list', { name: 'Budgets' })
  await within(list).findByText(name)
  const items = within(list).getAllByRole('listitem')
  return within(items.find((item) => within(item).queryByText(name))!)
}

async function openEditDialog(user: ReturnType<typeof userEvent.setup>, name: string = groceries) {
  const line = await findLine(name)
  await user.click(line.getByRole('button', { name: `Edit ${name} budget` }))
  return screen.findByRole('dialog')
}

async function dialogClosed() {
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
}

/** Records each body sent to `url`, then lets the default handler answer. */
function recordBodies(method: 'post' | 'patch', url: string) {
  const bodies: unknown[] = []
  server.use(
    http[method](url, async ({ request }) => {
      bodies.push(await request.clone().json())
    }),
  )
  return bodies
}

/** The report is a fixed seed: empty it once the stop reaches the API, as the backend would. */
function emptyReportOnceStopped() {
  let stopped = false
  server.use(
    http.post('/api/budgets/:id/stop', () => {
      stopped = true
    }),
    http.get('/api/budgets/report', () =>
      HttpResponse.json(stopped ? emptyReport : seedBudgetReport),
    ),
  )
}

async function stopGroceries(user: ReturnType<typeof userEvent.setup>) {
  const dialog = await openEditDialog(user)
  await user.click(within(dialog).getByRole('button', { name: 'Stop budget' }))
  const confirm = await screen.findByRole('dialog', { name: `Stop budgeting ${groceries}?` })
  await user.click(within(confirm).getByRole('button', { name: 'Stop budget' }))
}

function withDiningCategory() {
  server.use(
    http.get('/api/categories', () =>
      HttpResponse.json([
        ...seedCategories,
        { id: 'cat-5', name: 'Dining', type: 'EXPENSE', builtIn: false, fuelCategory: false },
      ]),
    ),
  )
}

/** The add-budget fields only exist inside the header's Add dialog. */
async function openAddDialog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'Add budget' }))
  return screen.findByRole('dialog')
}

describe('BudgetsPage', () => {
  beforeEach(() => setViewportWidth(VIEWPORT.desktop))
  afterEach(restoreViewport)

  it('fetches the categories once for the page and its embedded report (shared query)', async () => {
    let categoryRequests = 0
    server.use(
      http.get('/api/categories', () => {
        categoryRequests += 1
        return HttpResponse.json(seedCategories)
      }),
    )
    renderWithQueryClient(<BudgetsPage />)

    await findLine()

    expect(categoryRequests).toBe(1)
  })

  it('opens with the overview taken from the report totals (F045)', async () => {
    // Totals unlike the one line, so a sum taken in the browser would show.
    server.use(
      http.get('/api/budgets/report', () =>
        HttpResponse.json({
          lines: seedBudgetReport.lines,
          totals: { cap: 1420, actual: 541.85, remaining: 878.15 },
        }),
      ),
    )
    renderWithQueryClient(<BudgetsPage />)

    const overview = await screen.findByRole('group', { name: 'Budget overview' })
    expect(overview).toHaveTextContent('Spent of budgeted541.85 / 1,420.00')
    expect(overview).toHaveTextContent('Left878.15')
    expect(overview).toHaveTextContent('Budgeted categories only.')
  })

  it('shows a negative Left when the totals are over', async () => {
    renderWithQueryClient(<BudgetsPage />)

    const overview = await screen.findByRole('group', { name: 'Budget overview' })
    expect(overview).toHaveTextContent('Left-120.00')
  })

  it('shows each line as actual / cap, with an "Over budget" chip when it is over', async () => {
    renderWithQueryClient(<BudgetsPage />)

    const line = await findLine()
    expect(line.getByText('620.00')).toBeInTheDocument()
    expect(line.getByText('/ 500.00')).toBeInTheDocument()
    expect(line.getByText('Over budget')).toBeInTheDocument()
    expect(line.queryByText(/left$/)).not.toBeInTheDocument()
    expect(line.getByRole('progressbar', { name: 'Groceries budget usage' })).toBeInTheDocument()
  })

  it('shows what is left of a line within its cap, and none for a line without a cap', async () => {
    server.use(budgetReportWithNoCapHandler)
    renderWithQueryClient(<BudgetsPage />)

    const capped = await findLine()
    expect(capped.getByText('380.00 left')).toBeInTheDocument()
    expect(capped.queryByText('Over budget')).not.toBeInTheDocument()
    const noCap = await findLine('Other Expense')
    expect(noCap.getByText('45.00')).toBeInTheDocument()
    expect(noCap.getByText('No cap yet')).toBeInTheDocument()
    expect(noCap.queryByText(/left$/)).not.toBeInTheDocument()
  })

  it('takes over budget from the backend, not from comparing the amounts', async () => {
    server.use(
      http.get('/api/budgets/report', () =>
        HttpResponse.json({
          lines: [
            { categoryId: 'cat-1', cap: 500, actual: 620, remaining: -120, overBudget: false },
          ],
          totals: { cap: 500, actual: 620, remaining: -120 },
        }),
      ),
    )
    renderWithQueryClient(<BudgetsPage />)

    const line = await findLine()
    expect(line.queryByText('Over budget')).not.toBeInTheDocument()
  })

  it('has no pace, per-day or days-left text', async () => {
    renderWithQueryClient(<BudgetsPage />)
    await findLine()

    expect(screen.queryByText(/per day|a day|days left|pace/i)).not.toBeInTheDocument()
  })

  it('keeps the overview, with dashes for the cap and what is left, when no line has a cap (issue #394)', async () => {
    server.use(
      http.get('/api/budgets/report', () =>
        HttpResponse.json({
          lines: [
            { categoryId: 'cat-1', cap: null, actual: 45, remaining: null, overBudget: false },
          ],
          totals: { cap: 0, actual: 0, remaining: 0 },
        }),
      ),
    )
    renderWithQueryClient(<BudgetsPage />)
    await findLine()

    const overview = screen.getByRole('group', { name: 'Budget overview' })
    expect(overview).toHaveTextContent('Spent of budgeted0.00 / —')
    expect(overview).toHaveTextContent('Left—')
    expect(overview).toHaveTextContent('Budgeted categories only.')
  })

  it('says there are no budgets, with no overview, when none exists', async () => {
    server.use(
      http.get('/api/budgets', () => HttpResponse.json([])),
      http.get('/api/budgets/report', () => HttpResponse.json(emptyReport)),
    )
    renderWithQueryClient(<BudgetsPage />)

    expect(await screen.findByText('No budgets yet.')).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Budget overview' })).not.toBeInTheDocument()
    expect(screen.queryByText(/Stopped budgets/)).not.toBeInTheDocument()
  })

  it('offers only unbudgeted expense categories in the add-budget picker', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<BudgetsPage />)
    await findLine()
    const dialog = await openAddDialog(user)

    // Groceries is already budgeted and Salary is income - neither belongs here.
    await user.click(within(dialog).getByLabelText('Category'))
    expect(
      screen.queryByRole('option', { name: seedGroceriesCategory.name }),
    ).not.toBeInTheDocument()
    expect(screen.queryByRole('option', { name: seedSalaryCategory.name })).not.toBeInTheDocument()
  })

  it('reopens the add dialog empty after Cancel (issue #232)', async () => {
    withDiningCategory()
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<BudgetsPage />)
    await findLine()
    const dialog = await openAddDialog(user)

    await user.click(within(dialog).getByLabelText('Category'))
    await user.click(await screen.findByRole('option', { name: 'Dining' }))
    await user.type(within(dialog).getByRole('spinbutton', { name: 'Monthly cap' }), '150')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    const reopened = await openAddDialog(user)
    expect(within(reopened).getByRole('spinbutton', { name: 'Monthly cap' })).toHaveValue(null)
    expect(within(reopened).getByRole('combobox', { name: 'Category' })).not.toHaveTextContent(
      'Dining',
    )
  })

  it('marks the required fields, focuses the first and adds on Enter (F040)', async () => {
    withDiningCategory()
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<BudgetsPage />)
    await findLine()
    const dialog = await openAddDialog(user)

    const category = within(dialog).getByLabelText('Category')
    const cap = within(dialog).getByRole('spinbutton', { name: 'Monthly cap' })
    expect(category).toHaveFocus()
    expect(category).toHaveAttribute('aria-required', 'true')
    expect(within(dialog).getByText('Category *')).toBeVisible()
    expect(cap).toBeRequired()
    expect(within(dialog).getByText('Fields marked * are required')).toBeVisible()
    expect(within(dialog).getByRole('button', { name: 'Add' })).toBeDisabled()

    await user.click(category)
    await user.click(await screen.findByRole('option', { name: 'Dining' }))
    await user.type(cap, '{Enter}')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    await user.type(cap, '150{Enter}')

    await dialogClosed()
  })

  it('adds a new budget for an unbudgeted expense category', async () => {
    withDiningCategory()
    const posted = recordBodies('post', '/api/budgets')
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<BudgetsPage />)
    await findLine()
    const dialog = await openAddDialog(user)

    await user.click(within(dialog).getByLabelText('Category'))
    await user.click(await screen.findByRole('option', { name: 'Dining' }))
    await user.type(within(dialog).getByRole('spinbutton', { name: 'Monthly cap' }), '150')
    await user.click(within(dialog).getByRole('button', { name: 'Add' }))

    await dialogClosed()
    expect(posted).toEqual([expect.objectContaining({ categoryId: 'cat-5', monthlyCap: 150 })])
    const reopened = await openAddDialog(user)
    await user.click(within(reopened).getByLabelText('Category'))
    expect(screen.queryByRole('option', { name: 'Dining' })).not.toBeInTheDocument()
  })

  it('surfaces the 409 conflict message when create fails', async () => {
    withDiningCategory()
    server.use(budgetCreateConflictHandler)
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<BudgetsPage />)
    await findLine()
    const dialog = await openAddDialog(user)

    await user.click(within(dialog).getByLabelText('Category'))
    await user.click(await screen.findByRole('option', { name: 'Dining' }))
    await user.type(within(dialog).getByRole('spinbutton', { name: 'Monthly cap' }), '150')
    await user.click(within(dialog).getByRole('button', { name: 'Add' }))

    expect(
      await within(dialog).findByText(
        resolveErrorMessage('urn:my-finances:error:category-not-expense'),
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('edits a budget cap from the row dialog, which says since when it holds', async () => {
    const patched = recordBodies('patch', '/api/budgets/:id/cap')
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<BudgetsPage />)
    const dialog = await openEditDialog(user)

    expect(within(dialog).getByText(`Edit budget cap — ${groceries}`)).toBeInTheDocument()
    expect(within(dialog).getByText('Current cap from Jan 2026')).toBeInTheDocument()
    const cap = within(dialog).getByRole('spinbutton', { name: 'Monthly cap' })
    expect(cap).toHaveValue(seedGroceriesBudget.currentCap)
    expect(cap).toHaveFocus()
    await user.clear(cap)
    await user.type(cap, '750{Enter}')

    await dialogClosed()
    expect(patched).toEqual([expect.objectContaining({ monthlyCap: 750 })])
    const reopened = await openEditDialog(user)
    expect(within(reopened).getByRole('spinbutton', { name: 'Monthly cap' })).toHaveValue(750)
  })

  it('keeps Save disabled while the cap is not positive, and Cancel changes nothing', async () => {
    const patched = recordBodies('patch', '/api/budgets/:id/cap')
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<BudgetsPage />)
    const dialog = await openEditDialog(user)

    await user.clear(within(dialog).getByRole('spinbutton', { name: 'Monthly cap' }))
    expect(within(dialog).getByRole('button', { name: 'Save cap' })).toBeDisabled()
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))

    await dialogClosed()
    expect(patched).toHaveLength(0)
  })

  it('stops a budget after confirming: it moves to the collapsed stopped group', async () => {
    emptyReportOnceStopped()
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<BudgetsPage />)
    expect(screen.queryByRole('button', { name: /Stopped budgets/ })).not.toBeInTheDocument()
    const dialog = await openEditDialog(user)
    await user.click(within(dialog).getByRole('button', { name: 'Stop budget' }))
    const confirm = await screen.findByRole('dialog', { name: `Stop budgeting ${groceries}?` })
    expect(within(confirm).getByText(/Past months keep the cap they had/)).toBeInTheDocument()
    await user.click(within(confirm).getByRole('button', { name: 'Stop budget' }))

    const group = await screen.findByRole('button', { name: 'Stopped budgets (1)' })
    await dialogClosed()
    expect(group).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('button', { name: 'Resume budget' })).not.toBeInTheDocument()
    expect(await screen.findByText('No active budgets for this month.')).toBeInTheDocument()

    await user.click(group)
    const stopped = within(await screen.findByRole('list', { name: 'Stopped budgets' }))
    expect(stopped.getByText(groceries)).toBeInTheDocument()
    expect(stopped.getByRole('button', { name: 'Resume budget' })).toBeInTheDocument()

    // Its category already has a budget: not offered for a duplicate.
    const addDialog = await openAddDialog(user)
    await user.click(within(addDialog).getByLabelText('Category'))
    expect(screen.queryByRole('option', { name: groceries })).not.toBeInTheDocument()
  })

  it('lists stopped budgets by category name', async () => {
    const names = ['Zoo', 'bills', 'Água']
    server.use(
      http.get('/api/categories', () =>
        HttpResponse.json(names.map((name) => ({ id: name, name, type: 'EXPENSE' }))),
      ),
      http.get('/api/budgets', () =>
        HttpResponse.json(
          names.map((name) => ({
            ...seedGroceriesBudget,
            id: name,
            categoryId: name,
            stopped: true,
          })),
        ),
      ),
      http.get('/api/budgets/report', () => HttpResponse.json(emptyReport)),
    )
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<BudgetsPage />)

    await user.click(await screen.findByRole('button', { name: 'Stopped budgets (3)' }))

    const items = within(await screen.findByRole('list', { name: 'Stopped budgets' })).getAllByRole(
      'listitem',
    )
    expect(items.map((item) => item.textContent?.match(/^(Zoo|bills|Água)/)?.[0])).toEqual([
      'Água',
      'bills',
      'Zoo',
    ])
  })

  it('does nothing when the stop confirmation is cancelled', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<BudgetsPage />)
    const dialog = await openEditDialog(user)
    await user.click(within(dialog).getByRole('button', { name: 'Stop budget' }))

    const confirm = await screen.findByRole('dialog', { name: `Stop budgeting ${groceries}?` })
    await user.click(within(confirm).getByRole('button', { name: 'Cancel' }))

    await dialogClosed()
    expect(screen.queryByRole('button', { name: /Stopped budgets/ })).not.toBeInTheDocument()
  })

  it('shows the error inside the stop confirmation, which stays open, when stopping fails', async () => {
    server.use(http.post('/api/budgets/:id/stop', () => HttpResponse.error()))
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<BudgetsPage />)

    await stopGroceries(user)

    const confirm = screen.getByRole('dialog', { name: `Stop budgeting ${groceries}?` })
    expect(await within(confirm).findByText('Network error')).toBeInTheDocument()
    expect(confirm).toBeInTheDocument()
    // The page banner is hidden behind the dialog, so the message exists once.
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    expect(screen.queryByRole('button', { name: /Stopped budgets/ })).not.toBeInTheDocument()
  })

  it('leaves no old error after Cancel, on the page or in the next dialog', async () => {
    server.use(http.post('/api/budgets/:id/stop', () => HttpResponse.error()))
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<BudgetsPage />)
    await stopGroceries(user)
    const confirm = screen.getByRole('dialog', { name: `Stop budgeting ${groceries}?` })
    await within(confirm).findByText('Network error')

    await user.click(within(confirm).getByRole('button', { name: 'Cancel' }))
    await dialogClosed()
    expect(screen.queryByText('Network error')).not.toBeInTheDocument()
    const edit = await openEditDialog(user)

    expect(within(edit).queryByRole('alert')).not.toBeInTheDocument()
  })

  it('resumes a stopped budget through the cap dialog', async () => {
    emptyReportOnceStopped()
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<BudgetsPage />)
    await stopGroceries(user)
    await dialogClosed()

    await user.click(await screen.findByRole('button', { name: 'Stopped budgets (1)' }))
    await user.click(await screen.findByRole('button', { name: 'Resume budget' }))

    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(`Resume budget — ${groceries}`)).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Stop budget' })).not.toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Resume with this cap' })).toBeDisabled()
    await user.type(within(dialog).getByRole('spinbutton', { name: 'Monthly cap' }), '640')
    await user.click(within(dialog).getByRole('button', { name: 'Resume with this cap' }))

    await dialogClosed()
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /Stopped budgets/ })).not.toBeInTheDocument(),
    )
  })

  it('shows a report skeleton only when the report fetch is slow', async () => {
    server.use(
      http.get('/api/budgets/report', async () => {
        await delay(400)
        return HttpResponse.json({ lines: [], totals: { cap: 0, actual: 0, remaining: 0 } })
      }),
    )
    renderWithQueryClient(<BudgetsPage />)

    expect(await screen.findByRole('status', { name: 'Loading budget report' })).toBeInTheDocument()
    expect(await screen.findByText('No active budgets for this month.')).toBeInTheDocument()
    expect(screen.queryByRole('status', { name: 'Loading budget report' })).not.toBeInTheDocument()
  })

  // `successBody` must match what the default handler returns too (the after-retry case falls
  // through to it), so `loadedText` holds in both generated cases.
  expectLoadStates({
    render: () => renderWithQueryClient(<BudgetsPage />),
    url: '/api/budgets',
    successBody: seedBudgets,
    loadedText: groceries,
  })
})

describe('BudgetsPage local-time defaults', () => {
  beforeEach(() => {
    // 23:30 on 31 March in UTC-3 is already 1 April in UTC.
    vi.stubEnv('TZ', 'America/Sao_Paulo')
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 2, 31, 23, 30))
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
  })

  it('defaults the report month to the local month, not the UTC month', async () => {
    renderWithQueryClient(<BudgetsPage />)

    await screen.findByRole('group', { name: 'Month' })
    expect(pickerInput('Month')).toHaveValue(shownAs('2026-03'))
  })

  it('moves the report a month with the arrows (issue #325)', async () => {
    const requested: (string | null)[] = []
    server.use(
      http.get('/api/budgets/report', ({ request }) => {
        requested.push(new URL(request.url).searchParams.get('month'))
      }),
    )
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<BudgetsPage />)
    await screen.findByRole('group', { name: 'Month' })

    await user.click(screen.getByRole('button', { name: 'Next month' }))

    expect(pickerInput('Month')).toHaveValue(shownAs('2026-04'))
    await waitFor(() => expect(requested).toContain('2026-04'))

    await user.click(screen.getByRole('button', { name: 'Previous month' }))
    await user.click(screen.getByRole('button', { name: 'Previous month' }))

    expect(pickerInput('Month')).toHaveValue(shownAs('2026-02'))
    await waitFor(() => expect(requested).toContain('2026-02'))
  })
})

describe('BudgetsPage on a phone', () => {
  beforeEach(() => setViewportWidth(VIEWPORT.mobile))
  afterEach(restoreViewport)

  it('shows the same rows, no table, and keeps the edit action', async () => {
    renderWithQueryClient(<BudgetsPage />)

    const line = await findLine()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(line.getByText('620.00')).toBeInTheDocument()
    expect(line.getByRole('button', { name: `Edit ${groceries} budget` })).toBeInTheDocument()
  })
})
