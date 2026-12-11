import { describe, expect, it } from 'vitest'
import { act, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { server } from '../../mocks/server'
import { renderHookWithQueryClient } from '../../test/utils/renderWithQueryClient'
import { useLocale } from '../../providers/locale/useLocale'
import { useAccounts } from '../accounts/accountsQueries'
import { useCategories } from '../categories/categoriesQueries'
import { useInvestmentProducts } from '../investments/products/investmentProductsQueries'
import { useInvestmentCategories } from '../investments/taxonomy/investmentCategoriesQueries'
import { useInvestmentSegments } from '../investments/taxonomy/investmentSegmentsQueries'
import { usePaymentMethods } from '../paymentMethods/paymentMethodsQueries'
import { useVehicles } from '../vehicles/vehiclesQueries'

/** Out of order, with an accented initial that a char code sort would put after Z. */
const ROWS = ['Zeta', 'beta', 'Ágora'].map((name) => ({ id: `id-${name}`, name }))
const A_TO_Z = ['Ágora', 'beta', 'Zeta']

const LISTS = [
  ['accounts', '/api/accounts', () => useAccounts()],
  ['categories', '/api/categories', () => useCategories()],
  ['vehicles', '/api/vehicles', () => useVehicles()],
  ['payment methods', '/api/payment-methods', () => usePaymentMethods()],
  ['investment segments', '/api/investment-segments', () => useInvestmentSegments()],
] as const

describe('name-ordered lists', () => {
  it.each(LISTS)('lists %s from A to Z', async (_, url, useList) => {
    server.use(http.get(url, () => HttpResponse.json(ROWS)))
    const { result } = renderHookWithQueryClient(useList)

    await waitFor(() => expect(result.current.data?.map((row) => row.name)).toEqual(A_TO_Z))
  })

  it('lists investment categories and their sub-categories from A to Z', async () => {
    server.use(
      http.get('/api/investment-categories', () =>
        HttpResponse.json(ROWS.map((row) => ({ ...row, subcategories: ROWS }))),
      ),
    )
    const { result } = renderHookWithQueryClient(() => useInvestmentCategories())

    await waitFor(() => expect(result.current.data?.map((c) => c.name)).toEqual(A_TO_Z))
    expect(result.current.data?.[0]?.subcategories.map((s) => s.name)).toEqual(A_TO_Z)
  })

  it('lists every investment product from A to Z, across pages', async () => {
    server.use(
      http.get('/api/investment-products', ({ request }) => {
        const number = Number(new URL(request.url).searchParams.get('page'))
        const content = number === 0 ? ROWS.slice(0, 2) : ROWS.slice(2)
        return HttpResponse.json({
          content,
          page: { size: 2, number, totalElements: 3, totalPages: 2 },
        })
      }),
    )
    const { result } = renderHookWithQueryClient(() => useInvestmentProducts())

    await waitFor(() => expect(result.current.data?.map((p) => p.name)).toEqual(A_TO_Z))
  })

  it('orders seeded names by their translation, again after a language change', async () => {
    const { result } = renderHookWithQueryClient(() => ({
      methods: usePaymentMethods(),
      locale: useLocale(),
    }))
    const names = () => result.current.methods.data?.map((method) => method.name)
    await waitFor(() => expect(names()).toEqual(['Cash', 'Debit Card']))

    act(() => result.current.locale.toggleLocale())

    // "Cartão de Débito" before "Dinheiro".
    await waitFor(() => expect(names()).toEqual(['Debit Card', 'Cash']))
  })
})
