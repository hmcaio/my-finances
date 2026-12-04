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
import { formatMoney } from '../../i18n/format'
import { RecurringTemplatesPage } from './RecurringTemplatesPage'
import { renderWithQueryClient } from '../../test/utils/renderWithQueryClient'

/** Scopes queries to the templates settings table - the pending-occurrences widget below it
 * renders overlapping text (description/category/account), so an unscoped `getByText` would be
 * ambiguous, same reasoning as F006's `BudgetsPage.test.tsx`. */
function templatesTable() {
  return within(screen.getAllByRole('table')[0])
}

function pendingWidgetTable() {
  return within(screen.getAllByRole('table')[1])
}

/** The create-template fields only exist inside the header's Add dialog. */
async function openAddDialog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'Add recurring template' }))
  return screen.findByRole('dialog')
}

describe('RecurringTemplatesPage', () => {
  // jsdom has no viewport, which MUI treats as the tablet band (Category column hidden): these
  // tests assert the full desktop table.
  beforeEach(() => setViewportWidth(VIEWPORT.desktop))
  afterEach(restoreViewport)

  it('renders the seeded template with its current amount and day of month', async () => {
    renderWithQueryClient(<RecurringTemplatesPage />)

    const row = await findRow(seedRentRecurringTemplate.description, templatesTable())
    expect(
      row.getByText(formatMoney(seedRentRecurringTemplate.currentAmount!, 'en')),
    ).toBeInTheDocument()
    expect(row.getByText(String(seedRentRecurringTemplate.currentDayOfMonth))).toBeInTheDocument()
    expect(row.getByText('Active')).toBeInTheDocument()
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
    expect(rows.map((row) => within(row).getAllByRole('cell')[0].textContent)).toEqual([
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

  it('edits a template amount and day of month inline', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<RecurringTemplatesPage />)
    const row = await findRow(seedRentRecurringTemplate.description, templatesTable())

    await user.click(row.getByRole('button', { name: 'Edit amount and day' }))
    const amountInput = row.getByLabelText('Amount')
    await user.clear(amountInput)
    await user.type(amountInput, '1750')
    await user.click(row.getByRole('button', { name: 'Save cap' }))

    expect(await templatesTable().findByText(formatMoney(1750, 'en'))).toBeInTheDocument()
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

  it('refreshes the pending-occurrences widget after an inline cap edit', async () => {
    // The widget fetches its own data once on mount and takes no props - this proves the page
    // actually triggers a refetch (via remounting it) after a cap edit, rather than leaving it
    // showing the pre-edit amount until a full page reload.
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
    const row = await findRow(seedRentRecurringTemplate.description, templatesTable())
    expect(await pendingWidgetTable().findByText(formatMoney(1500, 'en'))).toBeInTheDocument()

    await user.click(row.getByRole('button', { name: 'Edit amount and day' }))
    const amountInput = row.getByLabelText('Amount')
    await user.clear(amountInput)
    await user.type(amountInput, '1750')
    await user.click(row.getByRole('button', { name: 'Save cap' }))

    expect(await pendingWidgetTable().findByText(formatMoney(1750, 'en'))).toBeInTheDocument()
  })

  it('stops an active template', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<RecurringTemplatesPage />)
    const row = await findRow(seedRentRecurringTemplate.description, templatesTable())

    await user.click(row.getByRole('button', { name: 'Stop' }))

    expect(await row.findByText('Stopped')).toBeInTheDocument()
  })

  // The templates table's load state is `combineLoadState(categoriesState, accountsState,
  // templatesState)` (F2 audit finding). Every one of those sources is also used by the embedded
  // `PendingOccurrencesWidget` (tested on its own above), so delaying/failing `/api/accounts` here
  // affects both tables at once - `expectLoadStates`'s assertions tolerate that (1..N matches)
  // rather than assuming a single "Loading…"/"Could not load data" instance.
  expectLoadStates({
    render: () => renderWithQueryClient(<RecurringTemplatesPage />),
    url: '/api/accounts',
    successBody: seedAccounts,
    loadedText: seedRentRecurringTemplate.description,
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

describe('RecurringTemplatesPage responsive layout (F021)', () => {
  afterEach(restoreViewport)

  async function findCard(description: string) {
    const list = await screen.findByRole('list', { name: 'Recurring templates' })
    await within(list).findByText(description)
    const items = within(list).getAllByRole('listitem')
    return within(items.find((item) => within(item).queryByText(description))!)
  }

  describe('mobile', () => {
    beforeEach(() => setViewportWidth(VIEWPORT.mobile))

    it('renders cards instead of a table, with category, account, amount, day and status', async () => {
      renderWithQueryClient(<RecurringTemplatesPage />)

      const card = await findCard(seedRentRecurringTemplate.description)
      expect(screen.queryByRole('table')).not.toBeInTheDocument()
      expect(card.getByText(seedGroceriesCategory.name, { exact: false })).toBeInTheDocument()
      expect(card.getByText(seedCheckingAccount.name, { exact: false })).toBeInTheDocument()
      // Amount and day share one line ("1500.00 · Day 5"), so match the whole line by regex.
      expect(
        card.getByText(
          new RegExp(
            `${formatMoney(seedRentRecurringTemplate.currentAmount!, 'en').replace('.', '\\.')}.*Day.*${seedRentRecurringTemplate.currentDayOfMonth}`,
          ),
        ),
      ).toBeInTheDocument()
      expect(card.getByText('Active')).toBeInTheDocument()
      expect(card.getByRole('button', { name: 'Edit amount and day' })).toBeInTheDocument()
      expect(card.getByRole('button', { name: 'Stop' })).toBeInTheDocument()
    })

    it('Edit opens a dialog with the amount and day of month', async () => {
      const user = userEvent.setup({ delay: null })
      renderWithQueryClient(<RecurringTemplatesPage />)
      const card = await findCard(seedRentRecurringTemplate.description)

      await user.click(card.getByRole('button', { name: 'Edit amount and day' }))

      const dialog = await screen.findByRole('dialog')
      const amountInput = within(dialog).getByLabelText('Amount')
      expect(amountInput).toHaveValue(seedRentRecurringTemplate.currentAmount)
      await user.clear(amountInput)
      await user.type(amountInput, '1750')
      await user.click(within(dialog).getByRole('button', { name: 'Save cap' }))

      // The card's amount/day share one line ("1,750.00 · Day 5"), so match by regex.
      expect(
        await screen.findByText(new RegExp(formatMoney(1750, 'en').replace('.', '\\.'))),
      ).toBeInTheDocument()
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    })
  })

  describe('tablet', () => {
    beforeEach(() => setViewportWidth(VIEWPORT.tablet))

    it('keeps the table without the Category column, reachable through the row expander', async () => {
      const user = userEvent.setup({ delay: null })
      renderWithQueryClient(<RecurringTemplatesPage />)

      const row = await findRow(seedRentRecurringTemplate.description, templatesTable())
      const table = templatesTable()
      expect(table.getByRole('columnheader', { name: 'Amount' })).toBeInTheDocument()
      expect(table.queryByRole('columnheader', { name: 'Category' })).not.toBeInTheDocument()

      await user.click(row.getByRole('button', { name: 'Show details' }))
      expect(await screen.findByText(seedGroceriesCategory.name)).toBeInTheDocument()
    })

    it('still edits amount/day inline in the row, with no edit dialog', async () => {
      const user = userEvent.setup({ delay: null })
      renderWithQueryClient(<RecurringTemplatesPage />)
      const row = await findRow(seedRentRecurringTemplate.description, templatesTable())

      await user.click(row.getByRole('button', { name: 'Edit amount and day' }))

      expect(row.getByLabelText('Amount')).toHaveValue(seedRentRecurringTemplate.currentAmount)
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })
})

describe('RecurringTemplatesPage row states', () => {
  const noCapTemplate = {
    ...seedRentRecurringTemplate,
    currentAmount: null,
    currentDayOfMonth: null,
  }
  const stoppedTemplate = { ...seedRentRecurringTemplate, active: false }

  afterEach(restoreViewport)

  function serveTemplates(...templates: (typeof seedRentRecurringTemplate)[]) {
    server.use(http.get('/api/recurring-templates', () => HttpResponse.json(templates)))
  }

  describe('desktop', () => {
    beforeEach(() => setViewportWidth(VIEWPORT.desktop))

    it('shows "No cap yet" and a dash for a template without a current cap', async () => {
      serveTemplates(noCapTemplate)
      renderWithQueryClient(<RecurringTemplatesPage />)

      const row = await findRow(noCapTemplate.description, templatesTable())
      expect(row.getByText('No cap yet')).toBeInTheDocument()
      expect(row.getByText('—')).toBeInTheDocument()
    })

    it('shows a stopped template as Stopped with a Reactivate button, and reactivates it', async () => {
      let active = false
      server.use(
        http.get('/api/recurring-templates', () =>
          HttpResponse.json([{ ...seedRentRecurringTemplate, active }]),
        ),
        http.post('/api/recurring-templates/:id/reactivate', () => {
          active = true
          return HttpResponse.json({ ...seedRentRecurringTemplate, active })
        }),
      )
      const user = userEvent.setup({ delay: null })
      renderWithQueryClient(<RecurringTemplatesPage />)
      const row = await findRow(stoppedTemplate.description, templatesTable())

      expect(row.getByText('Stopped')).toBeInTheDocument()
      expect(row.queryByRole('button', { name: 'Stop' })).not.toBeInTheDocument()
      await user.click(row.getByRole('button', { name: 'Reactivate' }))

      expect(await row.findByText('Active')).toBeInTheDocument()
    })

    it('swaps the amount and day cells for inputs while editing, hides Stop, and Cancel restores them', async () => {
      const user = userEvent.setup({ delay: null })
      renderWithQueryClient(<RecurringTemplatesPage />)
      const row = await findRow(seedRentRecurringTemplate.description, templatesTable())
      const money = formatMoney(seedRentRecurringTemplate.currentAmount!, 'en')

      await user.click(row.getByRole('button', { name: 'Edit amount and day' }))

      expect(row.getByLabelText('Amount')).toHaveValue(seedRentRecurringTemplate.currentAmount)
      expect(row.getByLabelText('Day of month')).toHaveValue(
        seedRentRecurringTemplate.currentDayOfMonth,
      )
      expect(row.queryByText(money)).not.toBeInTheDocument()
      expect(row.queryByRole('button', { name: 'Stop' })).not.toBeInTheDocument()
      expect(row.queryByRole('button', { name: 'Edit amount and day' })).not.toBeInTheDocument()

      await user.click(row.getByRole('button', { name: 'Cancel' }))

      expect(row.queryByLabelText('Amount')).not.toBeInTheDocument()
      expect(row.getByText(money)).toBeInTheDocument()
      expect(row.getByRole('button', { name: 'Stop' })).toBeInTheDocument()
    })

    it('disables Save cap while the edited amount is not positive', async () => {
      const user = userEvent.setup({ delay: null })
      renderWithQueryClient(<RecurringTemplatesPage />)
      const row = await findRow(seedRentRecurringTemplate.description, templatesTable())

      await user.click(row.getByRole('button', { name: 'Edit amount and day' }))
      await user.clear(row.getByLabelText('Amount'))
      await user.click(row.getByRole('button', { name: 'Save cap' }))

      // An invalid draft is not submitted: the row stays in edit mode.
      expect(row.getByLabelText('Amount')).toBeInTheDocument()
    })
  })

  describe('mobile', () => {
    beforeEach(() => setViewportWidth(VIEWPORT.mobile))

    async function findCard(description: string) {
      const list = await screen.findByRole('list', { name: 'Recurring templates' })
      await within(list).findByText(description)
      const items = within(list).getAllByRole('listitem')
      return within(items.find((item) => within(item).queryByText(description))!)
    }

    it('shows a stopped template without a cap as Stopped, "No cap yet · Day —", with Reactivate', async () => {
      serveTemplates({ ...noCapTemplate, active: false })
      renderWithQueryClient(<RecurringTemplatesPage />)

      const card = await findCard(noCapTemplate.description)

      expect(card.getByText('Stopped')).toBeInTheDocument()
      expect(card.getByText(/No cap yet.*Day.*—/)).toBeInTheDocument()
      expect(card.getByRole('button', { name: 'Reactivate' })).toBeInTheDocument()
      expect(card.queryByRole('button', { name: 'Stop' })).not.toBeInTheDocument()
    })

    it('edits in a dialog only: no inline inputs in the card, and Cancel closes the dialog unchanged', async () => {
      const user = userEvent.setup({ delay: null })
      renderWithQueryClient(<RecurringTemplatesPage />)
      const card = await findCard(seedRentRecurringTemplate.description)

      await user.click(card.getByRole('button', { name: 'Edit amount and day' }))

      const dialog = await screen.findByRole('dialog')
      expect(screen.getAllByLabelText('Amount')).toHaveLength(1)
      expect(card.getByRole('button', { name: 'Stop', hidden: true })).toBeInTheDocument()
      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(
        card.getByText(new RegExp(formatMoney(seedRentRecurringTemplate.currentAmount!, 'en'))),
      ).toBeInTheDocument()
    })
  })
})
