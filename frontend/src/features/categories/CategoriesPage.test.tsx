import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { server } from '../../mocks/server'
import {
  categoryCreateConflictHandler,
  categoryDeleteConflictHandler,
  seedCategories,
  seedDividendCategory,
  seedFuelCategory,
  seedGroceriesCategory,
  seedSalaryCategory,
} from '../../mocks/handlers/categories'
import { CATEGORY_NAME_MAX_LENGTH } from '../../api/categories/categories'
import { resolveErrorMessage } from '../../test/utils/errorMessages'
import { findRow } from '../../test/utils/testUtils'
import { renderWithQueryClient } from '../../test/utils/renderWithQueryClient'
import { describeSettingsPage } from '../../test/contracts/settingsPageContract'
import { restoreViewport, setViewportWidth, VIEWPORT } from '../../test/utils/viewport'
import { CategoriesPage } from './CategoriesPage'

const builtInExpense = seedCategories.find((c) => c.builtIn && c.type === 'EXPENSE')!
const builtInIncome = seedCategories.find((c) => c.builtIn && c.type === 'INCOME')!

/** The Expense or Income card. */
const card = (type: string) => within(screen.getByRole('region', { name: type }))

describe('CategoriesPage', () => {
  describeSettingsPage({
    page: <CategoriesPage />,
    seedRows: seedCategories,
    renameTarget: seedGroceriesCategory,
    deleteTarget: seedSalaryCategory,
    newName: 'Rent',
    addButtonLabel: 'Add category',
    addButtonRegion: 'Expense',
    conflict: {
      message: resolveErrorMessage('urn:my-finances:error:category-in-use'),
      handler: categoryDeleteConflictHandler,
    },
    duplicateName: {
      message: resolveErrorMessage('urn:my-finances:error:category-name-already-exists'),
      handler: categoryCreateConflictHandler,
    },
    maxLength: CATEGORY_NAME_MAX_LENGTH,
  })

  // Bespoke: type (income/expense), the built-in row per type, and their ordering have no
  // equivalent in the other settings pages, so they stay here on top of the shared contract.

  it('reopens the add dialog with the default type after Cancel (issue #232)', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<CategoriesPage />)
    await screen.findByText(builtInExpense.name)

    await user.click(card('Expense').getByRole('button', { name: 'Add category' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('combobox'))
    await user.click(await screen.findByRole('option', { name: 'Income' }))
    expect(within(screen.getByRole('dialog')).getByRole('combobox')).toHaveTextContent('Income')
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await user.click(card('Expense').getByRole('button', { name: 'Add category' }))
    expect(within(screen.getByRole('dialog')).getByRole('combobox')).toHaveTextContent('Expense')
  })

  it('lists each type with its built-in row first', async () => {
    renderWithQueryClient(<CategoriesPage />)
    await screen.findByText(builtInExpense.name)

    const names = (type: string) =>
      card(type)
        .getAllByRole('row')
        .map((row) => within(row).getAllByRole('cell')[0].textContent)
    expect(names('Expense')).toEqual([builtInExpense.name, 'Groceries'])
    expect(names('Income')).toEqual([builtInIncome.name, 'Salary'])
  })

  it.each([
    {
      locale: 'en',
      type: 'Expense',
      expected: ['Other Expense', 'Dining', 'Groceries', 'Health', 'Rent', 'Transport'],
    },
    {
      locale: 'pt-BR',
      type: 'Despesa',
      expected: ['Outras Despesas', 'Aluguel', 'Mercado', 'Restaurantes', 'Saúde', 'Transporte'],
    },
  ])(
    'lists the seeded names in the order they read in $locale (issue #379)',
    async ({ locale, type, expected }) => {
      localStorage.setItem('my-finances:locale', locale)
      const expense = (id: string, name: string, builtIn = false) => ({
        ...builtInExpense,
        id,
        name,
        builtIn,
      })
      server.use(
        http.get('/api/categories', () =>
          HttpResponse.json([
            expense('c1', 'Rent'),
            expense('c2', 'Groceries'),
            expense('c3', 'Health'),
            expense('c4', 'Dining'),
            expense('c5', 'Transport'),
            expense('c6', 'Other Expense', true),
          ]),
        ),
      )
      renderWithQueryClient(<CategoriesPage />)
      await screen.findByText(expected[0])

      const names = card(type)
        .getAllByRole('row')
        .map((row) => within(row).getAllByRole('cell')[0].textContent)
      expect(names).toEqual(expected)
    },
  )

  it('opens the add dialog with the type of the card that asked (F044)', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<CategoriesPage />)
    await screen.findByText(builtInExpense.name)

    await user.click(card('Income').getByRole('button', { name: 'Add category' }))

    expect(within(screen.getByRole('dialog')).getByRole('combobox')).toHaveTextContent('Income')
  })

  it('marks every protected category Built-in and says why below the cards (F044)', async () => {
    server.use(
      http.get('/api/categories', () =>
        HttpResponse.json([...seedCategories, seedFuelCategory, seedDividendCategory]),
      ),
    )
    renderWithQueryClient(<CategoriesPage />)
    await screen.findByText(seedFuelCategory.name)

    for (const { name } of [
      builtInExpense,
      builtInIncome,
      seedFuelCategory,
      seedDividendCategory,
    ]) {
      expect((await findRow(name)).getByText('Built-in')).toBeInTheDocument()
    }
    expect((await findRow('Groceries')).queryByText('Built-in')).not.toBeInTheDocument()
    expect(
      screen.getByText(
        'Type is fixed once a category exists. Built-in categories cannot be renamed or deleted.',
      ),
    ).toBeInTheDocument()
    // The footnote replaces the (i) button.
    expect(screen.queryByRole('button', { name: 'About this page' })).not.toBeInTheDocument()
  })

  it('offers neither a rename nor a delete action on a built-in row', async () => {
    // Issue #117: built-in used to allow Rename; now it's protected like fuel/dividend.
    renderWithQueryClient(<CategoriesPage />)
    await screen.findByText(builtInExpense.name)

    const row = await findRow(builtInExpense.name)
    expect(row.queryByRole('button', { name: 'Rename' })).not.toBeInTheDocument()
    expect(row.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
    // An ordinary row still has both.
    const ordinaryRow = await findRow('Groceries')
    expect(ordinaryRow.getByRole('button', { name: 'Rename' })).toBeInTheDocument()
    expect(ordinaryRow.getByRole('button', { name: 'Delete' })).toBeInTheDocument()
  })

  it('offers neither a rename nor a delete action on the fuel or dividend category', async () => {
    server.use(
      http.get('/api/categories', () =>
        HttpResponse.json([...seedCategories, seedFuelCategory, seedDividendCategory]),
      ),
    )
    renderWithQueryClient(<CategoriesPage />)
    await screen.findByText(seedFuelCategory.name)

    const fuelRow = await findRow(seedFuelCategory.name)
    expect(fuelRow.queryByRole('button', { name: 'Rename' })).not.toBeInTheDocument()
    expect(fuelRow.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
    const dividendRow = await findRow(seedDividendCategory.name)
    expect(dividendRow.queryByRole('button', { name: 'Rename' })).not.toBeInTheDocument()
    expect(dividendRow.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
  })

  // Bespoke load-state coverage: richer than the shared `expectLoadStates` pair (also checks that
  // dismissing the error banner doesn't bring the skeleton back), so it stays as-is rather than
  // being replaced by the generated cases (this page already had full F2 coverage).

  it('shows a loading skeleton only when the first fetch is slow, then the rows', async () => {
    server.use(
      http.get('/api/categories', async () => {
        await delay(400)
        return HttpResponse.json(seedCategories)
      }),
    )
    renderWithQueryClient(<CategoriesPage />)

    // One per card, each on its own delay timer, so the second can show after the first.
    await waitFor(() => expect(screen.getAllByText('Loading…')).toHaveLength(2))
    expect(await screen.findByText(seedGroceriesCategory.name)).toBeInTheDocument()
    expect(screen.queryByText('Loading…')).not.toBeInTheDocument()
  })

  it('shows a failure row, never a skeleton, after a failed first fetch, even with the banner dismissed', async () => {
    server.use(http.get('/api/categories', () => new HttpResponse(null, { status: 500 })))
    renderWithQueryClient(<CategoriesPage />)

    const alert = await screen.findByRole('alert')
    expect(await screen.findByText(/Could not load data/)).toBeInTheDocument()
    // Fake only the timer functions, and only after the real-timer waits above: findBy* polling
    // needs real timers, while the skeleton gate (useDelayedFlag's setTimeout) must be steppable.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      // fireEvent, not userEvent: RTL's async wrapper awaits a setTimeout(0) that never fires under fake timers.
      fireEvent.click(within(alert).getByRole('button', { name: 'Close' }))
      // Advance past the 150ms skeleton delay: the dismissed banner must not bring the skeleton back.
      await vi.advanceTimersByTimeAsync(250)
    } finally {
      vi.useRealTimers()
    }

    expect(screen.queryByText('Loading…')).not.toBeInTheDocument()
    expect(screen.getByText(/Could not load data/)).toBeInTheDocument()
  })

  it('retries a failed first fetch from the failure row', async () => {
    server.use(
      http.get('/api/categories', () => new HttpResponse(null, { status: 500 }), { once: true }),
    )
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<CategoriesPage />)

    await user.click(await screen.findByRole('button', { name: 'Retry' }))

    expect(await screen.findByText(seedGroceriesCategory.name)).toBeInTheDocument()
    expect(screen.queryByText(/Could not load data/)).not.toBeInTheDocument()
    // The banner from the failed attempt is cleared, not left showing after a successful retry.
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('CategoriesPage responsive layout (F021)', () => {
  afterEach(restoreViewport)

  it('keeps inline rename in the table row at every size (the table never becomes cards)', async () => {
    setViewportWidth(VIEWPORT.mobile)
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<CategoriesPage />)
    await screen.findByText(seedGroceriesCategory.name)

    const row = await findRow(seedGroceriesCategory.name)
    await user.click(row.getByRole('button', { name: 'Rename' }))

    expect(row.getByRole('textbox')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

describe('CategoriesPage starter categories prompt (issue #168)', () => {
  const protectedOnly = seedCategories.filter((c) => c.builtIn)

  it('is not offered while a regular category exists', async () => {
    renderWithQueryClient(<CategoriesPage />)
    await screen.findByText(seedGroceriesCategory.name)

    expect(screen.queryByRole('button', { name: 'Suggest categories' })).not.toBeInTheDocument()
  })

  it('offers the onboarding suggestions when only protected categories exist and creates the checked ones', async () => {
    const created: string[] = []
    server.use(
      http.get('/api/categories', () => HttpResponse.json(protectedOnly)),
      http.post('/api/categories', async ({ request }) => {
        created.push(((await request.json()) as { name: string }).name)
        return HttpResponse.json({}, { status: 201 })
      }),
    )
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<CategoriesPage />)

    await user.click(await screen.findByRole('button', { name: 'Suggest categories' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('checkbox', { name: 'Groceries' })).toBeChecked()

    await user.click(within(dialog).getByRole('checkbox', { name: 'Groceries' }))
    await user.click(within(dialog).getByRole('button', { name: /^Finish/ }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(created).toContain('Rent')
    expect(created).not.toContain('Groceries')
  })

  it('closes without creating anything on Cancel', async () => {
    server.use(http.get('/api/categories', () => HttpResponse.json(protectedOnly)))
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<CategoriesPage />)

    await user.click(await screen.findByRole('button', { name: 'Suggest categories' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByRole('button', { name: 'Suggest categories' })).toBeInTheDocument()
  })
})
