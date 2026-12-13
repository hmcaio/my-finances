import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { Route, Routes, useLocation } from 'react-router-dom'
import { server } from '../../../mocks/server'
import { seedAccounts, seedInvestmentAccount } from '../../../mocks/handlers/accounts'
import type { Account } from '../../../api/accounts/accounts'
import { renderWithRouter } from '../../../test/utils/testUtils'
import { InvestmentProductDetailPage } from './InvestmentProductDetailPage'

function InvestmentsProbe() {
  return <p>{`Investments page${useLocation().search}`}</p>
}

function SearchProbe() {
  return <p data-testid="search">{useLocation().search}</p>
}

/** Renders the product page; `query` is its `?tab=` / `?holding=` state. */
export function renderDetail(id = 'iprod-btc', extraAccounts: Account[] = [], query = '') {
  // The real accounts endpoint includes INVESTMENT accounts; the default seed keeps them out.
  server.use(
    http.get('/api/accounts', () =>
      HttpResponse.json([...seedAccounts, seedInvestmentAccount, ...extraAccounts]),
    ),
  )
  return renderWithRouter(
    <>
      <Routes>
        <Route path="/investment-products/:id" element={<InvestmentProductDetailPage />} />
        <Route path="/accounts" element={<p>Accounts page</p>} />
        <Route path="/investments" element={<InvestmentsProbe />} />
      </Routes>
      <SearchProbe />
    </>,
    { initialEntries: [`/investment-products/${id}${query}`] },
  )
}

/** The holding card of the account named `name`. */
export async function findHoldingCard(name: string) {
  return within(await screen.findByRole('region', { name }))
}

/** Opens the ⋮ menu of the product or of a holding's account. */
export async function openMenu(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(await screen.findByRole('button', { name: `Actions for ${name}` }))
}
