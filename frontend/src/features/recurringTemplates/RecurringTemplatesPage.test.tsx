import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { server } from '../../mocks/server'
import {
  seedCategories,
  seedDividendCategory,
  seedFuelCategory,
  seedGroceriesCategory,
  seedSalaryCategory,
} from '../../mocks/handlers/categories'
import {
  accountsWithInvestmentHandler,
  seedAccounts,
  seedCheckingAccount,
  seedInvestmentAccount,
} from '../../mocks/handlers/accounts'
import {
  seedRentPendingOccurrence,
  seedRentRecurringTemplate,
} from '../../mocks/handlers/recurringTemplates'
import { findRow } from '../../test/utils/testUtils'
import { expectLoadStates } from '../../test/contracts/loadStates'
import { restoreViewport, setViewportWidth, VIEWPORT } from '../../test/utils/viewport'
import { RecurringTemplatesPage } from './RecurringTemplatesPage'
import { renderWithQueryClient } from '../../test/utils/renderWithQueryClient'

const rent = seedRentRecurringTemplate.description

function templatesTable() {
  return within(screen.getByRole('table', { name: 'Recurring templates' }))
}

/** The pending block: its heading counts what is waiting. */
function findPendingBlock() {
  return screen.findByRole('region', { name: /occurrences? waiting/ })
}

async function openRowMenu(user: ReturnType<typeof userEvent.setup>, description: string = rent) {
  const row = await findRow(description, templatesTable())
  await user.click(row.getByRole('button', { name: `Actions for ${description}` }))
  return within(await screen.findByRole('menu'))
}

async function openEditDialog(user: ReturnType<typeof userEvent.setup>) {
  const menu = await openRowMenu(user)
  await user.click(menu.getByRole('menuitem', { name: 'Edit amount and day' }))
  return screen.findByRole('dialog')
}

async function dialogClosed() {
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
}

/** The create-template fields only exist inside the header's Add dialog. */
async function openAddDialog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'Add recurring' }))
  return screen.findByRole('dialog')
}

describe('RecurringTemplatesPage', () => {
  // jsdom has no viewport, which MUI treats as the tablet band (Category column hidden): these
  // tests assert the full desktop table.
  beforeEach(() => setViewportWidth(VIEWPORT.desktop))
  afterEach(restoreViewport)

  it('lists a template with day, description, category, account, signed amount and status', async () => {
    renderWithQueryClient(<RecurringTemplatesPage />)

    const row = await findRow(rent, templatesTable())
    expect(
      templatesTable()
        .getAllByRole('columnheader')
        .map((header) => header.textContent),
    ).toEqual(['Day', 'Description', 'Category', 'Account', 'Amount', 'Status', 'Actions'])
    expect(row.getByText('5')).toBeInTheDocument()
    expect(row.getByText(seedGroceriesCategory.name)).toBeInTheDocument()
    expect(row.getByText(seedCheckingAccount.name)).toBeInTheDocument()
    expect(row.getByText('− 1,500.00')).toBeInTheDocument()
    expect(row.getByText('Active')).toBeInTheDocument()
  })

  it('signs an income template with a plus', async () => {
    server.use(
      http.get('/api/recurring-templates', () =>
        HttpResponse.json([{ ...seedRentRecurringTemplate, categoryId: seedSalaryCategory.id }]),
      ),
    )
    renderWithQueryClient(<RecurringTemplatesPage />)

    const row = await findRow(rent, templatesTable())
    expect(row.getByText('+ 1,500.00')).toBeInTheDocument()
  })

  it('puts the pending block first, with Confirm and Dismiss (F045)', async () => {
    renderWithQueryClient(<RecurringTemplatesPage />)

    const block = await findPendingBlock()
    expect(within(block).getByRole('heading', { name: '1 occurrence waiting' })).toBeInTheDocument()
    expect(within(block).getByText(/dismiss skips this month/)).toBeInTheDocument()
    expect(within(block).getByRole('button', { name: 'Confirm occurrence' })).toBeInTheDocument()
    expect(within(block).getByRole('button', { name: 'Dismiss occurrence' })).toBeInTheDocument()
    const strip = await screen.findByRole('img', { name: /Today is day/ })
    const table = screen.getByRole('table', { name: 'Recurring templates' })
    expect(block.compareDocumentPosition(strip)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(strip.compareDocumentPosition(table)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('has no pending block when nothing waits', async () => {
    let asked = false
    server.use(
      http.get('/api/recurring-templates/pending', () => {
        asked = true
        return HttpResponse.json([])
      }),
    )
    renderWithQueryClient(<RecurringTemplatesPage />)
    await findRow(rent, templatesTable())
    await waitFor(() => expect(asked).toBe(true))

    await waitFor(() =>
      expect(screen.queryByRole('region', { name: /waiting/ })).not.toBeInTheDocument(),
    )
  })

  it('lists templates by day of month, then description, stopped ones last (issue #324)', async () => {
    const template = (description: string, day: number | null, active = true) => ({
      ...seedRentRecurringTemplate,
      id: description,
      description,
      active,
      currentDayOfMonth: day,
    })
    server.use(
      http.get('/api/recurring-templates', () =>
        HttpResponse.json([
          template('Old gym', 1, false),
          template('Salary', 28),
          template('Water', 5),
          template('Next year', null),
          template('Internet', 5),
        ]),
      ),
    )
    renderWithQueryClient(<RecurringTemplatesPage />)
    await findRow('Salary', templatesTable())

    const [, ...rows] = templatesTable().getAllByRole('row')
    expect(rows.map((row) => within(row).getAllByRole('cell')[1].textContent)).toEqual([
      'Internet',
      'Water',
      'Salary',
      'Next year',
      'Old gym',
    ])
  })

  it('never offers an investment account in the create form account dropdown', async () => {
    server.use(accountsWithInvestmentHandler)
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<RecurringTemplatesPage />)
    await findRow(seedRentRecurringTemplate.description, templatesTable())
    const dialog = await openAddDialog(user)

    await user.click(within(dialog).getByRole('combobox', { name: 'Account' }))

    const openAccount = seedAccounts.find((a) => !a.closed)!
    expect(await screen.findByRole('option', { name: openAccount.name })).toBeInTheDocument()
    expect(
      screen.queryByRole('option', { name: seedInvestmentAccount.name }),
    ).not.toBeInTheDocument()
  })

  it('never offers the fuel category in the create form category dropdown (issue #92)', async () => {
    server.use(
      http.get('/api/categories', () => HttpResponse.json([...seedCategories, seedFuelCategory])),
    )
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<RecurringTemplatesPage />)
    await findRow(seedRentRecurringTemplate.description, templatesTable())
    const dialog = await openAddDialog(user)

    await user.click(within(dialog).getByRole('combobox', { name: 'Category' }))

    expect(
      await screen.findByRole('option', { name: seedGroceriesCategory.name }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: seedFuelCategory.name })).not.toBeInTheDocument()
  })

  it('never offers the dividend category in the create form (issue #321)', async () => {
    server.use(
      http.get('/api/categories', () =>
        HttpResponse.json([...seedCategories, seedDividendCategory]),
      ),
    )
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<RecurringTemplatesPage />)
    await findRow(seedRentRecurringTemplate.description, templatesTable())
    const dialog = await openAddDialog(user)

    await user.click(within(dialog).getByRole('combobox', { name: 'Category' }))

    expect(
      await screen.findByRole('option', { name: seedGroceriesCategory.name }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('option', { name: seedDividendCategory.name }),
    ).not.toBeInTheDocument()
  })

  it('reopens the add dialog empty after Cancel (issue #232)', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<RecurringTemplatesPage />)
    await findRow(seedRentRecurringTemplate.description, templatesTable())
    const dialog = await openAddDialog(user)

    await user.click(within(dialog).getByLabelText('Category'))
    await user.click(await screen.findByRole('option', { name: seedGroceriesCategory.name }))
    await user.type(within(dialog).getByRole('combobox', { name: 'Description' }), 'Internet')
    await user.type(within(dialog).getByRole('spinbutton', { name: 'Amount' }), '120')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    const reopened = await openAddDialog(user)
    expect(within(reopened).getByRole('combobox', { name: 'Description' })).toHaveValue('')
    expect(within(reopened).getByRole('spinbutton', { name: 'Amount' })).toHaveValue(null)
    expect(within(reopened).getByRole('combobox', { name: 'Category' })).not.toHaveTextContent(
      seedGroceriesCategory.name,
    )
  })

  it('marks the required fields, focuses the first and adds on Enter (F040)', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<RecurringTemplatesPage />)
    await findRow(seedRentRecurringTemplate.description, templatesTable())
    const dialog = await openAddDialog(user)

    const category = within(dialog).getByLabelText('Category')
    const description = within(dialog).getByRole('combobox', { name: 'Description' })
    expect(description).toHaveFocus()
    expect(description.compareDocumentPosition(category)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(category).toHaveAttribute('aria-required', 'true')
    expect(within(dialog).getByLabelText('Account')).toHaveAttribute('aria-required', 'true')
    expect(within(dialog).getByText('Category *')).toBeVisible()
    expect(within(dialog).getByText('Account *')).toBeVisible()
    expect(description).toBeRequired()
    expect(within(dialog).getByRole('spinbutton', { name: 'Amount' })).toBeRequired()
    expect(within(dialog).getByRole('spinbutton', { name: 'Day of month' })).toBeRequired()
    expect(within(dialog).getByText('Fields marked * are required')).toBeVisible()
    expect(within(dialog).getByRole('button', { name: 'Add' })).toBeDisabled()

    await user.click(category)
    await user.click(await screen.findByRole('option', { name: seedGroceriesCategory.name }))
    await user.click(within(dialog).getByLabelText('Account'))
    await user.click(await screen.findByRole('option', { name: seedCheckingAccount.name }))
    await user.type(within(dialog).getByRole('spinbutton', { name: 'Amount' }), '120')
    await user.type(description, '{Enter}')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    await user.type(description, 'Internet{Enter}')

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(await templatesTable().findByText('Internet')).toBeInTheDocument()
  })

  it('fills category and account from a picked transaction description (F042)', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<RecurringTemplatesPage />)
    await findRow(seedRentRecurringTemplate.description, templatesTable())
    const dialog = await openAddDialog(user)

    await user.type(within(dialog).getByRole('combobox', { name: 'Description' }), 'week')
    const option = await screen.findByRole('option', { name: /Weekly groceries/ })
    expect(option).toHaveTextContent(seedGroceriesCategory.name)
    await user.click(option)

    expect(within(dialog).getByRole('combobox', { name: 'Category' })).toHaveTextContent(
      seedGroceriesCategory.name,
    )
    expect(within(dialog).getByRole('combobox', { name: 'Account' })).toHaveTextContent(
      seedCheckingAccount.name,
    )
    expect(within(dialog).getByRole('spinbutton', { name: 'Amount' })).toHaveValue(null)
  })

  it('forgets the accounts chosen by hand after Cancel (F042)', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<RecurringTemplatesPage />)
    await findRow(seedRentRecurringTemplate.description, templatesTable())
    const nubank = seedAccounts.find((a) => a.type === 'CREDIT_CARD')!
    const dialog = await openAddDialog(user)
    await user.click(within(dialog).getByLabelText('Account'))
    await user.click(await screen.findByRole('option', { name: nubank.name }))
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    const reopened = await openAddDialog(user)
    await user.type(within(reopened).getByRole('combobox', { name: 'Description' }), 'week')
    await user.click(await screen.findByRole('option', { name: /Weekly groceries/ }))

    expect(within(reopened).getByRole('combobox', { name: 'Account' })).toHaveTextContent(
      seedCheckingAccount.name,
    )
  })

  it('adds a new recurring template', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<RecurringTemplatesPage />)
    await findRow(seedRentRecurringTemplate.description, templatesTable())
    const dialog = await openAddDialog(user)

    await user.click(within(dialog).getByLabelText('Category'))
    await user.click(await screen.findByRole('option', { name: seedGroceriesCategory.name }))
    await user.click(within(dialog).getByLabelText('Account'))
    await user.click(await screen.findByRole('option', { name: seedCheckingAccount.name }))
    await user.type(within(dialog).getByRole('combobox', { name: 'Description' }), 'Internet')
    await user.type(within(dialog).getByRole('spinbutton', { name: 'Amount' }), '120')
    const dayInput = within(dialog).getByRole('spinbutton', { name: 'Day of month' })
    await user.clear(dayInput)
    await user.type(dayInput, '15')
    await user.click(within(dialog).getByRole('button', { name: 'Add' }))

    // The dialog (which hides the table from the accessibility tree while open) must close before
    // a `getByRole('table')`-scoped query can find it again.
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(await templatesTable().findByText('Internet')).toBeInTheDocument()
  })

  it('edits a template amount and day of month from its menu', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<RecurringTemplatesPage />)
    const dialog = await openEditDialog(user)

    expect(within(dialog).getByText(`Edit amount and day — ${rent}`)).toBeInTheDocument()
    expect(
      within(dialog).getByText(`${seedGroceriesCategory.name} · ${seedCheckingAccount.name}`),
    ).toBeInTheDocument()
    const amount = within(dialog).getByRole('spinbutton', { name: 'Amount' })
    expect(amount).toHaveValue(seedRentRecurringTemplate.currentAmount)
    expect(within(dialog).getByRole('spinbutton', { name: 'Day of month' })).toHaveValue(5)
    await user.clear(amount)
    expect(within(dialog).getByRole('button', { name: 'Save cap' })).toBeDisabled()
    await user.type(amount, '1750{Enter}')

    await dialogClosed()
    expect(await templatesTable().findByText('− 1,750.00')).toBeInTheDocument()
  })

  it('leaves the template alone when the edit is cancelled', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<RecurringTemplatesPage />)
    const dialog = await openEditDialog(user)

    await user.type(within(dialog).getByRole('spinbutton', { name: 'Amount' }), '9')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))

    await dialogClosed()
    expect(templatesTable().getByText('− 1,500.00')).toBeInTheDocument()
  })

  it('refreshes the pending-occurrences widget after creating a new template', async () => {
    // A brand-new template's effectiveFrom defaults to the current month, so catch-up may
    // immediately generate a pending occurrence for it - the widget must refetch to pick that up
    // rather than only showing what was there before the template existed.
    let pendingCallCount = 0
    server.use(
      http.get('/api/recurring-templates/pending', () => {
        pendingCallCount += 1
        return HttpResponse.json([seedRentPendingOccurrence])
      }),
    )
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<RecurringTemplatesPage />)
    await findRow(seedRentRecurringTemplate.description, templatesTable())
    await waitFor(() => expect(pendingCallCount).toBe(1))

    const dialog = await openAddDialog(user)
    await user.click(within(dialog).getByLabelText('Category'))
    await user.click(await screen.findByRole('option', { name: seedGroceriesCategory.name }))
    await user.click(within(dialog).getByLabelText('Account'))
    await user.click(await screen.findByRole('option', { name: seedCheckingAccount.name }))
    await user.type(within(dialog).getByRole('combobox', { name: 'Description' }), 'Internet')
    await user.type(within(dialog).getByRole('spinbutton', { name: 'Amount' }), '120')
    const dayInput = within(dialog).getByRole('spinbutton', { name: 'Day of month' })
    await user.clear(dayInput)
    await user.type(dayInput, '15')
    await user.click(within(dialog).getByRole('button', { name: 'Add' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await templatesTable().findByText('Internet')

    await waitFor(() => expect(pendingCallCount).toBe(2))
  })

  it('refreshes the pending block after a cap edit', async () => {
    let pendingCallCount = 0
    server.use(
      http.get('/api/recurring-templates/pending', () => {
        pendingCallCount += 1
        const amount = pendingCallCount === 1 ? 1500 : 1750
        return HttpResponse.json([{ ...seedRentPendingOccurrence, amount }])
      }),
    )
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<RecurringTemplatesPage />)
    const block = await findPendingBlock()
    expect(await within(block).findByText('− 1,500.00')).toBeInTheDocument()

    const dialog = await openEditDialog(user)
    const amount = within(dialog).getByRole('spinbutton', { name: 'Amount' })
    await user.clear(amount)
    await user.type(amount, '1750{Enter}')

    await dialogClosed()
    expect(await within(await findPendingBlock()).findByText('− 1,750.00')).toBeInTheDocument()
  })

  it('stops an active template from its menu, and reactivates it', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<RecurringTemplatesPage />)

    await user.click((await openRowMenu(user)).getByRole('menuitem', { name: 'Stop' }))
    const row = await findRow(rent, templatesTable())
    expect(await row.findByText('Inactive')).toBeInTheDocument()

    const menu = await openRowMenu(user)
    expect(menu.queryByRole('menuitem', { name: 'Stop' })).not.toBeInTheDocument()
    await user.click(menu.getByRole('menuitem', { name: 'Reactivate' }))
    expect(await row.findByText('Active')).toBeInTheDocument()
  })

  // The accounts list is behind both the pending block and the templates table, so
  // delaying/failing it affects both - `expectLoadStates` tolerates 1..N matches.
  expectLoadStates({
    render: () => renderWithQueryClient(<RecurringTemplatesPage />),
    url: '/api/accounts',
    successBody: seedAccounts,
    loadedText: rent,
  })
})

describe('RecurringTemplatesPage month strip (F045)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 6, 12))
  })
  afterEach(() => vi.useRealTimers())

  it('marks the active templates of the current month by kind, and not the stopped ones', async () => {
    server.use(
      http.get('/api/recurring-templates', () =>
        HttpResponse.json([
          seedRentRecurringTemplate,
          {
            ...seedRentRecurringTemplate,
            id: 'rt-salary',
            description: 'Salary',
            categoryId: seedSalaryCategory.id,
            currentDayOfMonth: 1,
          },
          {
            ...seedRentRecurringTemplate,
            id: 'rt-old',
            description: 'Old plan',
            active: false,
            currentDayOfMonth: 25,
          },
        ]),
      ),
    )
    renderWithQueryClient(<RecurringTemplatesPage />)

    expect(await screen.findByRole('heading', { name: 'December at a glance' })).toBeInTheDocument()
    expect(
      await screen.findByRole('img', {
        name: 'December: Salary (income) on day 1; Rent (bill) on day 5. Today is day 6.',
      }),
    ).toBeInTheDocument()
  })
})

describe('RecurringTemplatesPage local-time defaults', () => {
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

  it('sends the local month, not the UTC month, as the new template effectiveFrom', async () => {
    let sent: { effectiveFrom?: string } = {}
    server.use(
      http.post('/api/recurring-templates', async ({ request }) => {
        // Record the body, then fall through to the default (stateful) handler.
        sent = (await request.clone().json()) as { effectiveFrom?: string }
      }),
    )
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderWithQueryClient(<RecurringTemplatesPage />)
    await findRow(seedRentRecurringTemplate.description, templatesTable())
    const dialog = await openAddDialog(user)

    await user.click(within(dialog).getByLabelText('Category'))
    await user.click(await screen.findByRole('option', { name: seedGroceriesCategory.name }))
    await user.click(within(dialog).getByLabelText('Account'))
    await user.click(await screen.findByRole('option', { name: seedCheckingAccount.name }))
    await user.type(within(dialog).getByRole('combobox', { name: 'Description' }), 'Internet')
    await user.type(within(dialog).getByRole('spinbutton', { name: 'Amount' }), '120')
    await user.click(within(dialog).getByRole('button', { name: 'Add' }))

    await waitFor(() => expect(sent.effectiveFrom).toBe('2026-03'))
  })
})

describe('RecurringTemplatesPage narrower screens', () => {
  afterEach(restoreViewport)

  async function headers() {
    await findRow(rent, templatesTable())
    return templatesTable()
      .getAllByRole('columnheader')
      .map((header) => header.textContent)
  }

  it('drops the Category column on a tablet', async () => {
    setViewportWidth(VIEWPORT.tablet)
    renderWithQueryClient(<RecurringTemplatesPage />)

    expect(await headers()).toEqual([
      'Day',
      'Description',
      'Account',
      'Amount',
      'Status',
      'Actions',
    ])
  })

  it('keeps a table of day, description and amount on a phone, saying in words what is inactive', async () => {
    setViewportWidth(VIEWPORT.mobile)
    server.use(
      http.get('/api/recurring-templates', () =>
        HttpResponse.json([{ ...seedRentRecurringTemplate, active: false }]),
      ),
    )
    renderWithQueryClient(<RecurringTemplatesPage />)

    expect(await headers()).toEqual(['Day', 'Description', 'Amount', 'Actions'])
    const row = await findRow(rent, templatesTable())
    expect(row.getByText('Inactive')).toBeInTheDocument()
  })
})

describe('RecurringTemplatesPage row states', () => {
  it('shows "No cap yet" and a dash for a template without a current cap', async () => {
    server.use(
      http.get('/api/recurring-templates', () =>
        HttpResponse.json([
          { ...seedRentRecurringTemplate, currentAmount: null, currentDayOfMonth: null },
        ]),
      ),
    )
    renderWithQueryClient(<RecurringTemplatesPage />)

    const row = await findRow(rent, templatesTable())
    expect(row.getByText('No cap yet')).toBeInTheDocument()
    expect(row.getByText('—')).toBeInTheDocument()
  })

  it('says there are no templates when none exists', async () => {
    server.use(http.get('/api/recurring-templates', () => HttpResponse.json([])))
    renderWithQueryClient(<RecurringTemplatesPage />)

    expect(await screen.findByText('No recurring templates yet.')).toBeInTheDocument()
  })
})
