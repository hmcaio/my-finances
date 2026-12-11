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

export function renderDetail(id = 'iprod-btc', extraAccounts: Account[] = []) {
  // The real accounts endpoint includes INVESTMENT accounts; the default seed keeps them out.
  server.use(
    http.get('/api/accounts', () =>
      HttpResponse.json([...seedAccounts, seedInvestmentAccount, ...extraAccounts]),
    ),
  )
  return renderWithRouter(
    <Routes>
      <Route path="/investment-products/:id" element={<InvestmentProductDetailPage />} />
      <Route path="/accounts" element={<p>Accounts page</p>} />
      <Route path="/investments" element={<InvestmentsProbe />} />
    </Routes>,
    { initialEntries: [`/investment-products/${id}`] },
  )
}
