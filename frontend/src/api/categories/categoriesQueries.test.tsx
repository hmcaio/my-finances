import { describe, expect, it } from 'vitest'
import { waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { server } from '../../mocks/server'
import { categoryCreateConflictHandler, seedCategories } from '../../mocks/handlers/categories'
import { renderHookWithQueryClient } from '../../test/utils/renderWithQueryClient'
import { resolveErrorMessage } from '../../test/utils/errorMessages'
import { useCategories, useCreateCategory } from './categoriesQueries'

const seedCategoriesByName = seedCategories.toSorted((a, b) => a.name.localeCompare(b.name))

describe('categories hooks', () => {
  it('loads the category list', async () => {
    const { result } = renderHookWithQueryClient(() => useCategories())

    await waitFor(() => expect(result.current.data).toEqual(seedCategoriesByName))
  })

  it('surfaces a failed load as the query error', async () => {
    server.use(http.get('/api/categories', () => new HttpResponse(null, { status: 500 })))
    const { result } = renderHookWithQueryClient(() => useCategories())

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.data).toBeUndefined()
  })

  it('shares one request between two consumers of the same list', async () => {
    let requests = 0
    server.use(
      http.get('/api/categories', () => {
        requests += 1
        return HttpResponse.json(seedCategories)
      }),
    )
    const { result } = renderHookWithQueryClient(() => ({ a: useCategories(), b: useCategories() }))

    await waitFor(() => expect(result.current.a.data).toBeDefined())
    expect(result.current.b.data).toEqual(seedCategoriesByName)
    expect(requests).toBe(1)
  })

  it('refetches the list after a successful mutation', async () => {
    const { result } = renderHookWithQueryClient(() => ({
      list: useCategories(),
      create: useCreateCategory(),
    }))
    await waitFor(() => expect(result.current.list.data).toHaveLength(seedCategories.length))

    await result.current.create.mutateAsync({ name: 'Rent', type: 'EXPENSE' })

    await waitFor(() => expect(result.current.list.data?.map((c) => c.name)).toContain('Rent'))
  })

  it('leaves the cache alone after a failed mutation and keeps the conflict message', async () => {
    server.use(categoryCreateConflictHandler)
    let requests = 0
    server.use(
      http.get('/api/categories', () => {
        requests += 1
        return HttpResponse.json(seedCategories)
      }),
    )
    const { result } = renderHookWithQueryClient(() => ({
      list: useCategories(),
      create: useCreateCategory(),
    }))
    await waitFor(() => expect(result.current.list.data).toBeDefined())

    await expect(
      result.current.create.mutateAsync({ name: 'Groceries', type: 'EXPENSE' }),
    ).rejects.toThrow(resolveErrorMessage('urn:my-finances:error:category-name-already-exists'))

    expect(requests).toBe(1)
  })
})
