import { describe, expect, it } from 'vitest'
import { server } from '../../mocks/server'
import {
  accountAlreadyClosedConflictHandler,
  accountCreateConflictHandler,
  accountEditConflictHandler,
  seedAccounts,
  seedCheckingAccount,
  seedInvestmentAccount,
} from '../../mocks/handlers/accounts'
import { ApiError } from '../core/apiError'
import { resolveErrorMessage } from '../../test/utils/errorMessages'
import {
  closeAccount,
  createAccount,
  deleteAccount,
  editAccount,
  getAccount,
  getAccountCount,
  getAccounts,
  getAccountTotals,
} from './accounts'

describe('accounts API client', () => {
  it('getAccounts excludes closed accounts by default', async () => {
    const accounts = await getAccounts()

    expect(accounts).toEqual(seedAccounts.filter((a) => !a.closed))
  })

  it('getAccounts includes closed accounts when requested', async () => {
    const accounts = await getAccounts(true)

    expect(accounts).toEqual(seedAccounts)
  })

  it('getAccountTotals sums per account group, closed accounts only on request', async () => {
    await expect(getAccountTotals()).resolves.toEqual({
      cashAndBank: 1000,
      creditCardsOwed: 200,
      investments: 0,
    })
    expect((await getAccountTotals(true)).cashAndBank).toBe(1500)
  })

  it('getAccountCount counts every account, closed and investment ones included', async () => {
    const result = await getAccountCount()

    // seedAccounts (open and closed) plus the investment account the list handler hides.
    expect(result).toEqual({ count: seedAccounts.length + 1 })
  })

  it('getAccount returns a single account by id', async () => {
    const account = await getAccount('acct-1')

    expect(account).toEqual(seedCheckingAccount)
  })

  it('createAccount posts the new account, institution included, and returns the created one', async () => {
    const created = await createAccount({
      name: 'New Account',
      institutionId: 'inst-1',
      type: 'CHECKING',
      openingBalance: 100,
      openingBalanceDate: '2026-01-01',
    })

    expect(created).toMatchObject({
      name: 'New Account',
      institutionId: 'inst-1',
      type: 'CHECKING',
      balance: 100,
    })
    expect(created.id).toBeTruthy()
  })

  it('getAccount returns an INVESTMENT account with null opening fields', async () => {
    const account = await getAccount(seedInvestmentAccount.id)

    expect(account).toMatchObject({
      type: 'INVESTMENT',
      openingBalance: null,
      openingBalanceDate: null,
      balance: 0,
    })
  })

  it('createAccount posts an INVESTMENT account without opening fields', async () => {
    const created = await createAccount({
      name: 'XP Investimentos',
      institutionId: 'inst-1',
      type: 'INVESTMENT',
    })

    expect(created).toMatchObject({
      type: 'INVESTMENT',
      openingBalance: null,
      openingBalanceDate: null,
      balance: 0,
    })
  })

  it('closeAccount maps a 409 to a message that covers the open-products case', async () => {
    server.use(accountAlreadyClosedConflictHandler)

    const error: unknown = await closeAccount(seedInvestmentAccount.id).catch((err: unknown) => err)

    expect((error as ApiError).message).toBe(
      resolveErrorMessage('urn:my-finances:error:account-already-closed'),
    )
  })

  it('editAccount patches name and institution and returns the updated account', async () => {
    const updated = await editAccount('acct-1', { name: 'Renamed', institutionId: 'inst-2' })

    expect(updated).toMatchObject({ id: 'acct-1', name: 'Renamed', institutionId: 'inst-2' })
  })

  it('closeAccount posts to the close endpoint and returns the closed account', async () => {
    const closed = await closeAccount('acct-1')

    expect(closed).toMatchObject({ id: 'acct-1', closed: true })
    expect(closed.closedDate).toBeTruthy()
  })

  it('closeAccount maps a 409 to an ApiError', async () => {
    server.use(accountAlreadyClosedConflictHandler)

    const error: unknown = await closeAccount('acct-1').catch((err: unknown) => err)

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(409)
  })

  it('deleteAccount deletes an account without history', async () => {
    await deleteAccount('acct-2')

    const all = await getAccounts(true)
    expect(all.map((a) => a.id)).not.toContain('acct-2')
  })

  it('deleteAccount maps a 409 to the close-it-instead message', async () => {
    // acct-1 has seed history, so the default handler answers 409 without an override.
    const error: unknown = await deleteAccount('acct-1').catch((err: unknown) => err)

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(409)
    expect((error as ApiError).message).toBe(
      resolveErrorMessage('urn:my-finances:error:account-has-history'),
    )
  })

  it('deleteAccount surfaces a 404 for an unknown id', async () => {
    const error: unknown = await deleteAccount('nope').catch((err: unknown) => err)

    expect((error as ApiError).status).toBe(404)
  })

  it('createAccount maps a 409 to the duplicate-name message', async () => {
    server.use(accountCreateConflictHandler)

    const error: unknown = await createAccount({
      name: 'Itau Checking',
      institutionId: 'inst-1',
      type: 'CHECKING',
      openingBalance: 0,
      openingBalanceDate: '2026-01-01',
    }).catch((err: unknown) => err)

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(409)
    expect((error as ApiError).message).toBe(
      resolveErrorMessage('urn:my-finances:error:account-name-already-exists'),
    )
  })

  it('editAccount maps a 409 to the duplicate-name message', async () => {
    server.use(accountEditConflictHandler)

    const error: unknown = await editAccount('acct-2', {
      name: 'Itau Checking',
      institutionId: 'inst-1',
    }).catch((err: unknown) => err)

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(409)
    expect((error as ApiError).message).toBe(
      resolveErrorMessage('urn:my-finances:error:account-name-already-exists'),
    )
  })
})
