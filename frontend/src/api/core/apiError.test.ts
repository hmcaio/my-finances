import { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import { afterEach, describe, expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../../mocks/server'
import i18n from '../../i18n/i18n'
import { API_TIMEOUT_MS, apiClient } from './client'
import { ApiError, defaultErrorMessage, unwrap, validationCodeMessage } from './apiError'

describe('unwrap - F040 a 404 that carries errors[]', () => {
  const sheetNotFound = {
    type: 'urn:my-finances:error:investment-snapshot-sheet-holdings-not-found',
    errors: [
      { field: 'entries[1].holdingId', code: 'investment-holding-not-found' },
      { field: 'entries[3].holdingId', code: 'investment-holding-not-found' },
    ],
  }

  it('words the failure from its mapped type and still passes the rows through as fieldErrors', async () => {
    server.use(http.post('/api/things', () => HttpResponse.json(sheetNotFound, { status: 404 })))

    const error: unknown = await unwrap(apiClient.post('/things')).catch((err: unknown) => err)

    const apiError = error as ApiError
    expect(apiError.status).toBe(404)
    expect(apiError.type).toBe(sheetNotFound.type)
    expect(apiError.message).toBe(
      'The holdings highlighted below no longer exist, so nothing was saved. Clear their balances and save again.',
    )
    expect(apiError.fieldErrors).toEqual(sheetNotFound.errors)
  })

  it('gives each code its own reason for a screen that shows them per row', () => {
    expect(validationCodeMessage('investment-holding-not-found')).toBe(
      'This holding no longer exists. Clear its balance and save again.',
    )
    expect(validationCodeMessage('positive-or-zero')).toBe("This value can't be negative.")
    expect(validationCodeMessage('some-brand-new-invariant')).toBeUndefined()
  })
})

describe('unwrap - F033 locale-aware messages', () => {
  afterEach(() => {
    void i18n.changeLanguage('en')
  })

  it('resolves the same type to pt-BR text once pt-BR is the active language', async () => {
    void i18n.changeLanguage('pt-BR')
    server.use(
      http.get('/api/things', () =>
        HttpResponse.json(
          { type: 'urn:my-finances:error:account-has-history', title: 'Account has history' },
          { status: 409 },
        ),
      ),
    )

    const error: unknown = await unwrap(apiClient.get('/things')).catch((err: unknown) => err)

    expect((error as ApiError).message).toBe(
      'Esta conta tem histórico (transações, transferências, modelos recorrentes ou produtos de investimento) e não pode ser excluída - encerre-a em vez disso.',
    )
  })

  it('resolves a validation code to pt-BR text once pt-BR is the active language', async () => {
    void i18n.changeLanguage('pt-BR')
    server.use(
      http.post('/api/things', () =>
        HttpResponse.json(
          {
            type: 'urn:my-finances:error:method-argument-not-valid',
            errors: [{ field: 'description', code: 'not-blank' }],
          },
          { status: 400 },
        ),
      ),
    )

    const error: unknown = await unwrap(apiClient.post('/things')).catch((err: unknown) => err)

    expect((error as ApiError).message).toBe('Este campo é obrigatório.')
  })

  it('words a network failure from errors:networkError once pt-BR is the active language', async () => {
    void i18n.changeLanguage('pt-BR')
    server.use(http.get('/api/things', () => HttpResponse.error()))

    const error: unknown = await unwrap(apiClient.get('/things')).catch((err: unknown) => err)

    expect((error as ApiError).message).toBe('Erro de rede')
  })
})

describe('a request that gets no answer in time', () => {
  // MSW's XHR mock never fires `timeout`, so the adapter fails the way axios's own does.
  async function timedOut(): Promise<ApiError> {
    const adapter = (config: InternalAxiosRequestConfig) =>
      Promise.reject(new AxiosError('timeout of 50ms exceeded', AxiosError.ETIMEDOUT, config))
    const error: unknown = await unwrap(apiClient.get('/things', { adapter })).catch(
      (err: unknown) => err,
    )
    return error as ApiError
  }

  it('is worded as a timeout, not as a network failure', async () => {
    const error = await timedOut()

    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(0)
    expect(error.message).toBe(
      'The server took too long to answer. Check whether the change was saved before trying again.',
    )
  })

  it('is worded in pt-BR once that is the active language', async () => {
    void i18n.changeLanguage('pt-BR')

    expect((await timedOut()).message).toBe(
      'O servidor demorou demais para responder. Confira se a alteração foi salva antes de tentar de novo.',
    )
  })

  it('is what the shared client reports a timeout as, with a limit on every call', () => {
    expect(apiClient.defaults.timeout).toBe(API_TIMEOUT_MS)
    expect(apiClient.defaults.transitional?.clarifyTimeoutError).toBe(true)
  })
})

describe('unwrap', () => {
  it('resolves with the response data on success', async () => {
    server.use(http.get('/api/things', () => HttpResponse.json({ id: 'thing-1' })))

    await expect(unwrap(apiClient.get('/things'))).resolves.toEqual({ id: 'thing-1' })
  })

  it('maps a response whose RFC 9457 type is in the central map to its message', async () => {
    server.use(
      http.get('/api/things', () =>
        HttpResponse.json(
          { type: 'urn:my-finances:error:account-has-history', title: 'Account has history' },
          { status: 409 },
        ),
      ),
    )

    const error: unknown = await unwrap(apiClient.get('/things')).catch((err: unknown) => err)

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(409)
    expect((error as ApiError).type).toBe('urn:my-finances:error:account-has-history')
    expect((error as ApiError).message).toBe(
      'This account has history (transactions, transfers, recurring templates or investment products) and cannot be deleted - close it instead.',
    )
  })

  it('maps the method-validation type (a bounded query parameter, F037) to its message', async () => {
    server.use(
      http.get('/api/things', () =>
        HttpResponse.json(
          { type: 'urn:my-finances:error:handler-method-validation' },
          { status: 400 },
        ),
      ),
    )

    const error: unknown = await unwrap(apiClient.get('/things')).catch((err: unknown) => err)

    expect((error as ApiError).status).toBe(400)
    expect((error as ApiError).message).toBe('One of the values is not valid.')
  })

  it.each([
    ['goal-archived', 'This goal is archived. Restore it first.'],
    [
      'goal-allocation-exceeds-product',
      'A product cannot be allocated more than 100% across your goals. Lower a percentage here or on another goal that uses it.',
    ],
    [
      'investment-product-allocated-to-goal',
      'This product is allocated to a goal, so it cannot be deleted. Remove it from the goal first, or close it instead.',
    ],
  ])('maps the goals type %s (F039) to its message', async (slug, message) => {
    server.use(
      http.get('/api/things', () =>
        HttpResponse.json({ type: `urn:my-finances:error:${slug}` }, { status: 409 }),
      ),
    )

    const error: unknown = await unwrap(apiClient.get('/things')).catch((err: unknown) => err)

    expect((error as ApiError).message).toBe(message)
  })

  it('falls back to the generic status message when the type is absent', async () => {
    server.use(http.get('/api/things', () => new HttpResponse(null, { status: 404 })))

    const error: unknown = await unwrap(apiClient.get('/things')).catch((err: unknown) => err)

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).type).toBeUndefined()
    expect((error as ApiError).message).toBe('Request failed with status 404')
  })

  it('falls back to the generic status message when the type is unrecognized', async () => {
    server.use(
      http.get('/api/things', () =>
        HttpResponse.json({ type: 'urn:my-finances:error:some-brand-new-case' }, { status: 409 }),
      ),
    )

    const error: unknown = await unwrap(apiClient.get('/things')).catch((err: unknown) => err)

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).type).toBe('urn:my-finances:error:some-brand-new-case')
    expect((error as ApiError).message).toBe('Request failed with status 409')
  })

  it('maps a network failure (no response) to ApiError status 0', async () => {
    server.use(http.get('/api/things', () => HttpResponse.error()))

    const error: unknown = await unwrap(apiClient.get('/things')).catch((err: unknown) => err)

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(0)
    // Axios's own message ("Network Error") is English whatever the language: the app words it.
    expect((error as ApiError).message).toBe('Network error')
  })

  it('leaves fieldErrors undefined when the response carries no errors array', async () => {
    server.use(http.get('/api/things', () => new HttpResponse(null, { status: 404 })))

    const error: unknown = await unwrap(apiClient.get('/things')).catch((err: unknown) => err)

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).fieldErrors).toBeUndefined()
  })
})

describe('unwrap - F032 bean-validation errors[] extension', () => {
  it('builds a joined summary string from the per-code message map and passes through fieldErrors', async () => {
    server.use(
      http.post('/api/things', () =>
        HttpResponse.json(
          {
            type: 'urn:my-finances:error:method-argument-not-valid',
            errors: [
              { field: 'amount', code: 'positive' },
              { field: 'description', code: 'not-blank' },
            ],
          },
          { status: 400 },
        ),
      ),
    )

    const error: unknown = await unwrap(apiClient.post('/things')).catch((err: unknown) => err)

    expect(error).toBeInstanceOf(ApiError)
    const apiError = error as ApiError
    expect(apiError.status).toBe(400)
    expect(apiError.type).toBe('urn:my-finances:error:method-argument-not-valid')
    expect(apiError.message).toContain('greater than zero')
    expect(apiError.message).toContain('required')
    expect(apiError.fieldErrors).toEqual([
      { field: 'amount', code: 'positive' },
      { field: 'description', code: 'not-blank' },
    ])
  })

  it('does not repeat the same message twice when several fields share one code', async () => {
    server.use(
      http.post('/api/things', () =>
        HttpResponse.json(
          {
            type: 'urn:my-finances:error:method-argument-not-valid',
            errors: [
              { field: 'name', code: 'not-blank' },
              { field: 'description', code: 'not-blank' },
            ],
          },
          { status: 400 },
        ),
      ),
    )

    const error: unknown = await unwrap(apiClient.post('/things')).catch((err: unknown) => err)

    const message = (error as ApiError).message
    expect(message.match(/required/g)).toHaveLength(1)
  })

  it('falls back to the generic status message when every code is unrecognized', async () => {
    server.use(
      http.post('/api/things', () =>
        HttpResponse.json(
          {
            type: 'urn:my-finances:error:method-argument-not-valid',
            errors: [{ field: null, code: 'some-brand-new-invariant' }],
          },
          { status: 400 },
        ),
      ),
    )

    const error: unknown = await unwrap(apiClient.post('/things')).catch((err: unknown) => err)

    expect((error as ApiError).message).toBe('Request failed with status 400')
    expect((error as ApiError).fieldErrors).toEqual([
      { field: null, code: 'some-brand-new-invariant' },
    ])
  })

  it('reports a cross-field (@AssertTrue) violation with a null field the same way', async () => {
    server.use(
      http.post('/api/things', () =>
        HttpResponse.json(
          {
            type: 'urn:my-finances:error:method-argument-not-valid',
            errors: [{ field: null, code: 'at-most-one-resulting-balance-per-product' }],
          },
          { status: 400 },
        ),
      ),
    )

    const error: unknown = await unwrap(apiClient.post('/things')).catch((err: unknown) => err)

    expect((error as ApiError).fieldErrors).toEqual([
      { field: null, code: 'at-most-one-resulting-balance-per-product' },
    ])
  })
})

describe('defaultErrorMessage', () => {
  it("returns the ApiError's own message when there is no status override", () => {
    const error = new ApiError(404, 'Not found')

    expect(defaultErrorMessage(error)).toBe('Not found')
  })

  it('returns the override for the matching status', () => {
    const error = new ApiError(404, 'Not found')

    expect(defaultErrorMessage(error, { 404: 'This record was deleted elsewhere.' })).toBe(
      'This record was deleted elsewhere.',
    )
  })

  it("falls back to the ApiError's own message when no override matches its status", () => {
    const error = new ApiError(500, 'Server error')

    expect(defaultErrorMessage(error, { 404: 'This record was deleted elsewhere.' })).toBe(
      'Server error',
    )
  })

  it('returns a plain Error message for a non-ApiError error', () => {
    expect(defaultErrorMessage(new Error('boom'))).toBe('boom')
  })

  it('returns a generic fallback for something that is not even an Error', () => {
    expect(defaultErrorMessage('not an error')).toBe('Something went wrong.')
  })
})
