import { describe, expect, it } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { server } from '../../../../mocks/server'
import { seedInvestmentAccount } from '../../../../mocks/handlers/accounts'
import { investmentProductCreateConflictHandler } from '../../../../mocks/handlers/investmentProducts'
import { resolveErrorMessage } from '../../../../test/utils/errorMessages'
import { renderWithRouter, selectOption } from '../../../../test/utils/testUtils'
import { AccountInvestmentProductsSection } from './AccountInvestmentProductsSection'
import { typePicker } from '../../../../test/utils/pickers'

function renderSection(accountClosed = false) {
  return renderWithRouter(
    <AccountInvestmentProductsSection
      accountId={seedInvestmentAccount.id}
      accountClosed={accountClosed}
    />,
  )
}

function optionNames() {
  return screen.getAllByRole('option').map((o) => o.textContent)
}

/**
 * Records the body of the next request to `method path`, then falls through to the default
 * (stateful) handler, so the follow-up refetch sees the saved product.
 */
function captureBody(method: 'post' | 'patch', path: string) {
  const sent: { body?: Record<string, unknown> } = {}
  server.use(
    http[method](path, async ({ request }) => {
      sent.body = (await request.clone().json()) as Record<string, unknown>
    }),
  )
  return sent
}

/** The add form only exists inside the header's dialog (F021: no panel below the table). */
async function openAddDialog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: '+ Add product' }))
  return screen.findByRole('dialog', { name: 'Add product' })
}

/** The list item of the product named `name`. */
async function findRow(name: string) {
  const list = await screen.findByRole('list', { name: 'Investment holdings' })
  await within(list).findByText(name)
  const items = within(list).getAllByRole('listitem')
  return within(items.find((item) => within(item).queryByText(name))!)
}

/**
 * The section lists what this account holds (F022/ADR 0020, F049): the open holdings of the
 * snapshot sheet read, linking out to the product's own page for management. Only product creation
 * (which creates the first holding too) still happens here.
 */
describe('AccountInvestmentProductsSection', () => {
  it('lists the holdings by product name, whatever order the API returns', async () => {
    const names = ['Zeta Fund', 'beta Fund', 'Índice Fund']
    server.use(
      http.get('/api/investment-snapshot-sheet', () =>
        HttpResponse.json(
          names.map((name) => ({
            holdingId: name,
            productId: name,
            productName: name,
            ticker: null,
            accountId: seedInvestmentAccount.id,
            accountName: seedInvestmentAccount.name,
            latestSnapshot: null,
            needsSnapshot: false,
          })),
        ),
      ),
    )
    renderSection()

    const links = await screen.findAllByRole('link', { name: /Fund$/ })
    expect(links.map((link) => link.textContent)).toEqual(['beta Fund', 'Índice Fund', 'Zeta Fund'])
  })

  it('lists each open holding with its category and sub-category, and no closed one', async () => {
    renderSection()

    const selic = await findRow('Tesouro Selic 2029')
    expect(await selic.findByText('Fixed Income · Tesouro Selic')).toBeInTheDocument()
    // A category-only product shows no sub-category.
    expect((await findRow('Bitcoin')).getByText('Crypto')).toBeInTheDocument()
    expect(screen.queryByText('Old CDB')).not.toBeInTheDocument()
  })

  it('links each product to its page, with its latest value and the date it is from', async () => {
    renderSection()

    const bitcoin = await findRow('Bitcoin')
    expect(bitcoin.getByRole('link', { name: 'Bitcoin' })).toHaveAttribute(
      'href',
      '/investment-products/iprod-btc',
    )
    // Seeded: latest snapshot 900 on 2026-08-05, and a buy newer than it.
    expect(bitcoin.getByText('900.00')).toBeInTheDocument()
    expect(bitcoin.getByText('Aug 05, 2026 · Needs snapshot')).toBeInTheDocument()
    const selic = await findRow('Tesouro Selic 2029')
    expect(selic.getByText('No snapshot')).toBeInTheDocument()
    expect(selic.getByText('-')).toBeInTheDocument()
  })

  it('follows the chosen category in the sub-category select and resets it on change', async () => {
    const user = userEvent.setup({ delay: null })
    renderSection()
    await screen.findByText('Bitcoin')
    const dialog = within(await openAddDialog(user))

    // No category yet: the sub-category select is disabled.
    expect(dialog.getByRole('combobox', { name: 'Sub-category' })).toHaveAttribute(
      'aria-disabled',
      'true',
    )

    await selectOption(user, 'Category', 'Fixed Income', dialog)
    await user.click(dialog.getByRole('combobox', { name: 'Sub-category' }))
    expect(optionNames()).toEqual(['No sub-category', 'CDB', 'Tesouro Selic'])
    await user.click(screen.getByRole('option', { name: 'Tesouro Selic' }))
    expect(dialog.getByRole('combobox', { name: 'Sub-category' })).toHaveTextContent(
      'Tesouro Selic',
    )

    // Changing the category drops the previous sub-category and offers the new one's.
    await selectOption(user, 'Category', 'Variable Income', dialog)
    expect(dialog.getByRole('combobox', { name: 'Sub-category' })).toHaveTextContent(
      'No sub-category',
    )
    await user.click(dialog.getByRole('combobox', { name: 'Sub-category' }))
    expect(optionNames()).toEqual(['No sub-category', 'ETFs'])
  })

  it('adds a product with a sub-category, creating its first holding in this account', async () => {
    const user = userEvent.setup({ delay: null })
    const sent = captureBody('post', '/api/investment-products')
    renderSection()
    await screen.findByText('Bitcoin')
    const dialog = within(await openAddDialog(user))

    await user.type(dialog.getByRole('textbox', { name: 'Product name' }), 'CDB 110% Test')
    await selectOption(user, 'Category', 'Fixed Income', dialog)
    await selectOption(user, 'Sub-category', 'CDB', dialog)
    await user.click(dialog.getByRole('button', { name: 'Add product' }))

    await waitFor(() =>
      expect(sent.body).toEqual({
        accountId: seedInvestmentAccount.id,
        investmentCategoryId: 'icat-fixed',
        investmentSubcategoryId: 'isub-cdb',
        name: 'CDB 110% Test',
      }),
    )
    expect(await screen.findByText('CDB 110% Test')).toBeInTheDocument()
    // The dialog closes on success.
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Add product' })).not.toBeInTheDocument(),
    )
  })

  it('adds a product together with an opening position and its snapshot (F038)', async () => {
    const user = userEvent.setup({ delay: null })
    const sent = captureBody('post', '/api/investment-products')
    renderSection()
    await screen.findByText('Bitcoin')
    const dialog = within(await openAddDialog(user))

    await user.type(dialog.getByRole('textbox', { name: 'Product name' }), 'KNRI11 Test')
    await selectOption(user, 'Category', 'Variable Income', dialog)
    await selectOption(user, 'Sub-category', 'ETFs', dialog)
    await user.click(dialog.getByRole('button', { name: 'Opening position (optional)' }))
    await typePicker(user, 'As of', '2026-07-01', dialog)
    await user.type(dialog.getByRole('spinbutton', { name: 'Cotas' }), '40')
    await user.type(dialog.getByRole('spinbutton', { name: 'Average price' }), '150')
    await user.type(dialog.getByLabelText('Current value (optional)'), '6400')
    await user.click(dialog.getByRole('button', { name: 'Add product' }))

    await waitFor(() =>
      expect(sent.body?.openingPosition).toEqual({
        asOfDate: '2026-07-01',
        quantity: 40,
        unitPrice: 150,
        currentValue: 6400,
      }),
    )
    expect(await screen.findByText('KNRI11 Test')).toBeInTheDocument()
    // The new holding has the snapshot recorded in the same call: not flagged, value shown.
    const row = await findRow('KNRI11 Test')
    expect(row.getByText('6,400.00')).toBeInTheDocument()
    expect(row.queryByText('Needs snapshot')).not.toBeInTheDocument()
  })

  it('an opening position without a current value leaves the new holding needing a snapshot (F038)', async () => {
    const user = userEvent.setup({ delay: null })
    renderSection()
    await screen.findByText('Bitcoin')
    const dialog = within(await openAddDialog(user))

    await user.type(dialog.getByRole('textbox', { name: 'Product name' }), 'KNRI11 Test')
    await selectOption(user, 'Category', 'Variable Income', dialog)
    await user.click(dialog.getByRole('button', { name: 'Opening position (optional)' }))
    await user.type(dialog.getByRole('spinbutton', { name: 'Cotas' }), '40')
    await user.type(dialog.getByRole('spinbutton', { name: 'Average price' }), '150')
    await user.click(dialog.getByRole('button', { name: 'Add product' }))

    const row = await findRow('KNRI11 Test')
    expect(row.getByText('Needs snapshot')).toBeInTheDocument()
  })

  it('adds an exchange-traded product with a ticker and no segment field (F026, #230)', async () => {
    const user = userEvent.setup({ delay: null })
    const sent = captureBody('post', '/api/investment-products')
    renderSection()
    await screen.findByText('Bitcoin')
    const dialog = within(await openAddDialog(user))

    await user.type(dialog.getByRole('textbox', { name: 'Product name' }), 'BOVA11 Test')
    // Ticker and segment stay hidden until a sub-category makes them relevant.
    await selectOption(user, 'Category', 'Variable Income', dialog)
    expect(dialog.queryByRole('textbox', { name: 'Ticker' })).not.toBeInTheDocument()
    await selectOption(user, 'Sub-category', 'ETFs', dialog)
    await user.type(dialog.getByRole('textbox', { name: 'Ticker' }), 'BOVA11')
    // Segments are FII sectors: an ETF has none.
    expect(dialog.queryByRole('combobox', { name: 'Segment' })).not.toBeInTheDocument()
    await user.click(dialog.getByRole('button', { name: 'Add product' }))

    await waitFor(() => expect(sent.body).toMatchObject({ name: 'BOVA11 Test', ticker: 'BOVA11' }))
    expect(sent.body?.segmentId).toBeUndefined()
    expect(await screen.findByText('BOVA11 Test')).toBeInTheDocument()
  })

  it('saves a category-only product (Crypto) without a sub-category', async () => {
    const user = userEvent.setup({ delay: null })
    const sent = captureBody('post', '/api/investment-products')
    renderSection()
    await screen.findByText('Bitcoin')
    const dialog = within(await openAddDialog(user))

    await user.type(dialog.getByRole('textbox', { name: 'Product name' }), 'Ethereum')
    await selectOption(user, 'Category', 'Crypto', dialog)
    await user.click(dialog.getByRole('combobox', { name: 'Sub-category' }))
    // Crypto has no sub-categories: the only option is "none".
    expect(optionNames()).toEqual(['No sub-category'])
    await user.keyboard('{Escape}')
    await user.click(dialog.getByRole('button', { name: 'Add product' }))

    expect(await screen.findByText('Ethereum')).toBeInTheDocument()
    expect(sent.body).toEqual({
      accountId: seedInvestmentAccount.id,
      investmentCategoryId: 'icat-crypto',
      name: 'Ethereum',
    })
  })

  it('keeps Add disabled until a name and a category are given', async () => {
    const user = userEvent.setup({ delay: null })
    renderSection()
    await screen.findByText('Bitcoin')
    const dialog = within(await openAddDialog(user))
    const add = dialog.getByRole('button', { name: 'Add product' })

    expect(add).toBeDisabled()
    await user.type(dialog.getByRole('textbox', { name: 'Product name' }), 'Ethereum')
    expect(add).toBeDisabled()
    await selectOption(user, 'Category', 'Crypto', dialog)
    expect(add).toBeEnabled()
  })

  it('surfaces the save-conflict message when creating a product is refused', async () => {
    server.use(investmentProductCreateConflictHandler)
    const user = userEvent.setup({ delay: null })
    renderSection()
    await screen.findByText('Bitcoin')
    const dialog = within(await openAddDialog(user))

    await user.type(dialog.getByRole('textbox', { name: 'Product name' }), 'Bitcoin')
    await selectOption(user, 'Category', 'Crypto', dialog)
    await user.click(dialog.getByRole('button', { name: 'Add product' }))

    expect(
      await screen.findByText(
        resolveErrorMessage('urn:my-finances:error:investment-product-name-already-exists'),
      ),
    ).toBeInTheDocument()
  })

  it('hides the add button on a closed account', async () => {
    renderSection(true)
    await screen.findByText('Bitcoin')

    expect(screen.queryByRole('button', { name: '+ Add product' })).not.toBeInTheDocument()
  })

  it('shows an empty state for an account without holdings', async () => {
    server.use(http.get('/api/investment-snapshot-sheet', () => HttpResponse.json([])))
    renderSection()

    expect(await screen.findByText('No products yet.')).toBeInTheDocument()
  })

  it('shows a loading skeleton only when the first fetch is slow, then the rows', async () => {
    server.use(
      http.get('/api/investment-snapshot-sheet', async () => {
        await delay(400)
        return HttpResponse.json([])
      }),
    )
    renderSection()

    expect(await screen.findByText('Loading…')).toBeInTheDocument()
    expect(await screen.findByText('No products yet.')).toBeInTheDocument()
    expect(screen.queryByText('Loading…')).not.toBeInTheDocument()
  })

  it('shows a retryable notice instead of raw ids when the categories cannot be loaded', async () => {
    server.use(
      http.get('/api/investment-categories', () => new HttpResponse(null, { status: 500 })),
    )
    renderSection()

    expect((await screen.findAllByText(/Could not load data/)).length).toBeGreaterThan(0)
    expect(screen.queryByText('Bitcoin')).not.toBeInTheDocument()
  })
})
