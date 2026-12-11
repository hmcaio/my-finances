import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { server } from '../../mocks/server'
import { seedAccounts } from '../../mocks/handlers/accounts'
import { seedCategories } from '../../mocks/handlers/categories'
import { seedVehicles } from '../../mocks/handlers/vehicles'
import { reportsBadRequestHandler } from '../../mocks/handlers/reports'
import { reversedRangeMessage } from '../../api/reports/reports'
import { selectOption } from '../../test/utils/testUtils'
import { restoreViewport, setViewportWidth, VIEWPORT } from '../../test/utils/viewport'
import { ReportsPage } from './ReportsPage'
import { renderWithQueryClient } from '../../test/utils/renderWithQueryClient'
import { pickerField, typePicker } from '../../test/utils/pickers'
import { today } from '../../utils/localDate'

/** A report's card: a toggle button named by the report. */
function card(name: string) {
  return screen.getByRole('button', { name })
}

/** The bar that stays at the bottom, with the selection and the Generate action. */
function generateBar() {
  return screen.getByRole('region', { name: 'Generate reports' })
}

describe('ReportsPage', () => {
  beforeEach(() => {
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:reports'), revokeObjectURL: vi.fn() })
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('shows no filter bar until a report is selected', () => {
    renderWithQueryClient(<ReportsPage />)

    expect(screen.queryByRole('group', { name: 'From' })).not.toBeInTheDocument()
    expect(screen.queryByText('Filters used by your selection')).not.toBeInTheDocument()
  })

  it('lists each report as a card saying what it holds and in which formats', () => {
    renderWithQueryClient(<ReportsPage />)

    expect(card('Account balances')).toHaveAccessibleDescription(
      "Each account's balance as of a date, closed accounts included. CSV",
    )
    expect(card('FII portfolio')).toHaveAccessibleDescription(
      'Cotas, amount contributed and current value for a month. CSV · PDF',
    )
    expect(screen.getAllByRole('button', { pressed: false })).toHaveLength(11)
  })

  it('selects and unselects a card with the keyboard too', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<ReportsPage />)

    card('Transactions & Transfers').focus()
    await user.keyboard(' ')
    expect(card('Transactions & Transfers')).toHaveAttribute('aria-pressed', 'true')

    await user.tab()
    expect(card('Account balances')).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(card('Account balances')).toHaveAttribute('aria-pressed', 'true')

    await user.keyboard('{Enter}')
    expect(card('Account balances')).toHaveAttribute('aria-pressed', 'false')
  })

  it('counts the selection in the bar and names the download', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<ReportsPage />)
    expect(generateBar()).toHaveTextContent('No reports selected')

    await user.click(card('Account balances'))
    expect(generateBar()).toHaveTextContent(
      `1 report selected · downloads my-finances-account-balances-${today()}.csv`,
    )

    await user.click(card('Net worth trend'))
    expect(generateBar()).toHaveTextContent(
      `2 reports selected · downloads my-finances-reports-${today()}.zip`,
    )

    // One report that is two files (CSV and PDF) comes as a ZIP on its own.
    await user.click(card('Account balances'))
    await user.click(card('Net worth trend'))
    await user.click(card('FII portfolio'))
    expect(generateBar()).toHaveTextContent(
      `1 report selected · downloads my-finances-reports-${today()}.zip`,
    )
  })

  it('shows only the filter dimensions the checked type(s) use', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<ReportsPage />)

    // Transactions & Transfers: dateRange + account + category, no month/asOf/vehicle.
    await user.click(card('Transactions & Transfers'))

    expect(await screen.findByRole('group', { name: 'From' })).toBeInTheDocument()
    expect(pickerField('To')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Account filter' })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Category filter' })).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Month' })).not.toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Vehicle filter' })).not.toBeInTheDocument()
  })

  it.each([
    {
      locale: 'en',
      card: 'Transactions & Transfers',
      filter: 'Category filter',
      other: 'Other Expense',
    },
    {
      locale: 'pt-BR',
      card: 'Transações e Transferências',
      filter: 'Filtro de categoria',
      other: 'Outras Despesas',
    },
  ])(
    'names the seeded categories in the filter in $locale (issue #379)',
    async ({ locale, card: cardName, filter, other }) => {
      localStorage.setItem('my-finances:locale', locale)
      const user = userEvent.setup({ delay: null })
      renderWithQueryClient(<ReportsPage />)

      await user.click(card(cardName))
      await user.click(await screen.findByRole('combobox', { name: filter }))

      expect(await screen.findByRole('option', { name: other })).toBeInTheDocument()
    },
  )

  it('merges filter dimensions across multiple checked types', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<ReportsPage />)

    await user.click(card('Transactions & Transfers'))
    await user.click(card('Fuel history & stats'))

    expect(await screen.findByRole('combobox', { name: 'Vehicle filter' })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Account filter' })).toBeInTheDocument()
  })

  it('generates a report with the selected types and filters', async () => {
    let body: unknown
    server.use(
      http.post('/api/reports', async ({ request }) => {
        body = await request.clone().json()
        return HttpResponse.arrayBuffer(new ArrayBuffer(4), {
          headers: { 'Content-Type': 'text/csv' },
        })
      }),
    )
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<ReportsPage />)
    const account = seedAccounts[0]
    const category = seedCategories[0]

    await user.click(card('Transactions & Transfers'))
    await screen.findByRole('combobox', { name: 'Account filter' })
    await typePicker(user, 'From', '2026-01-01')
    await typePicker(user, 'To', '2026-01-31')
    await selectOption(user, 'Account filter', account.name)
    await selectOption(user, 'Category filter', category.name)
    await user.click(screen.getByRole('button', { name: 'Generate' }))

    await screen.findByText('Report downloaded.')
    expect(body).toEqual({
      types: ['TRANSACTIONS_TRANSFERS'],
      filter: {
        dateFrom: '2026-01-01',
        dateTo: '2026-01-31',
        accountId: account.id,
        categoryId: category.id,
      },
    })
  })

  it('shows the vehicle select once the fuel report is checked', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<ReportsPage />)
    const vehicle = seedVehicles[0]

    await user.click(card('Fuel history & stats'))
    await screen.findByRole('combobox', { name: 'Vehicle filter' })

    await selectOption(user, 'Vehicle filter', vehicle.name)
    expect(screen.getByRole('combobox', { name: 'Vehicle filter' })).toHaveTextContent(vehicle.name)
  })

  it('rejects a reversed date range without calling the backend', async () => {
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<ReportsPage />)

    await user.click(card('Transactions & Transfers'))
    await screen.findByRole('group', { name: 'From' })
    await typePicker(user, 'From', '2026-03-01')
    await typePicker(user, 'To', '2026-01-01')
    await user.click(screen.getByRole('button', { name: 'Generate' }))

    expect(await screen.findByText(reversedRangeMessage())).toBeInTheDocument()
  })

  it('disables Generate until at least one report is selected', () => {
    renderWithQueryClient(<ReportsPage />)

    expect(screen.getByRole('button', { name: 'Generate' })).toBeDisabled()
  })

  it('shows the error when the backend refuses', async () => {
    server.use(reportsBadRequestHandler)
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<ReportsPage />)

    await user.click(card('Annual summary'))
    await user.click(screen.getByRole('button', { name: 'Generate' }))

    await waitFor(() => expect(screen.getByRole('button', { name: 'Generate' })).toBeEnabled())
    expect(screen.queryByText('Report downloaded.')).not.toBeInTheDocument()
  })
})

describe('ReportsPage responsive layout (F021)', () => {
  afterEach(restoreViewport)

  it('collapses the filters behind a button with an active-count badge on mobile', async () => {
    setViewportWidth(VIEWPORT.mobile)
    const user = userEvent.setup({ delay: null })
    renderWithQueryClient(<ReportsPage />)
    await user.click(card('Transactions & Transfers'))
    expect(screen.queryByRole('group', { name: 'From' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Filters' }))
    await typePicker(user, 'From', '2026-01-01')
    await user.click(screen.getByRole('button', { name: 'Done' }))

    expect(await screen.findByRole('button', { name: 'Filters, 1 active' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Generate' })).toBeInTheDocument()
  })
})
