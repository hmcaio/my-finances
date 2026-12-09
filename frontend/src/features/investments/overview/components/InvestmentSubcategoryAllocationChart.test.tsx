import { describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { server } from '../../../../mocks/server'
import { seedAllocationBySubcategory } from '../../../../mocks/handlers/investmentAllocation'
import { renderWithQueryClient } from '../../../../test/utils/renderWithQueryClient'
import { formatMoney } from '../../../../i18n/format'
import { InvestmentSubcategoryAllocationChart } from './InvestmentSubcategoryAllocationChart'

function legend() {
  return within(screen.getByRole('list', { name: 'Allocation by sub-category legend' }))
}

describe('InvestmentSubcategoryAllocationChart', () => {
  it('shows one flat slice per sub-category row, with no drill-down control', async () => {
    renderWithQueryClient(<InvestmentSubcategoryAllocationChart />)

    expect(
      await screen.findByRole('img', { name: 'Allocation by sub-category' }),
    ).toBeInTheDocument()
    const items = legend().getAllByRole('listitem')
    // Crypto's null slice, CDB and Tesouro Selic - every SUBCATEGORY row, flat, at once.
    expect(items).toHaveLength(seedAllocationBySubcategory.length)
    expect(items[0]).toHaveTextContent('No sub-category')
    expect(items[1]).toHaveTextContent('CDB*')
    expect(items[2]).toHaveTextContent('Tesouro Selic')
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it("shows the response's total and portfolio shares", async () => {
    // Figures no sum or division of the row values gives, so only the response can be their source.
    server.use(
      http.get('/api/investments/allocation', () =>
        HttpResponse.json({
          rows: seedAllocationBySubcategory.map((row) => ({ ...row, percentage: 11.1 })),
          totals: { totalValue: 5555 },
        }),
      ),
    )
    renderWithQueryClient(<InvestmentSubcategoryAllocationChart />)
    const ring = await screen.findByRole('img', { name: 'Allocation by sub-category' })

    expect(ring).toHaveTextContent(formatMoney(5555, 'en'))
    expect(legend().getAllByRole('listitem')[1]).toHaveTextContent('(11.1%)')
    expect(ring.querySelector('title')).toHaveTextContent('11.1%')
  })
})
