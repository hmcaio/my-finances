import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import { API_KEY_ROOT } from '../core/queryClient'
import { useNameOrder } from '../core/useNameOrder'
import {
  closeAccount,
  createAccount,
  deleteAccount,
  editAccount,
  getAccount,
  getAccountCount,
  getAccounts,
  getAccountTotals,
  type Account,
  type UpdateAccountRequest,
} from './accounts'

export const accountKeys = {
  all: [API_KEY_ROOT, 'accounts'] as const,
  list: (includeClosed: boolean) => [...accountKeys.all, 'list', { includeClosed }] as const,
  detail: (id: string) => [...accountKeys.all, 'detail', id] as const,
  count: () => [...accountKeys.all, 'count'] as const,
  totals: (includeClosed: boolean) => [...accountKeys.all, 'totals', { includeClosed }] as const,
}

const accountLabel = (account: Account) => account.name

/**
 * The account list, by name. Toggling `includeClosed` keeps the previous rows on screen while the other
 * list loads, so the table doesn't fall back to its skeleton.
 */
export function useAccounts(includeClosed = false) {
  return useQuery({
    queryKey: accountKeys.list(includeClosed),
    queryFn: () => getAccounts(includeClosed),
    placeholderData: keepPreviousData,
    select: useNameOrder(accountLabel),
  })
}

export function useAccountTotals(includeClosed = false) {
  return useQuery({
    queryKey: accountKeys.totals(includeClosed),
    queryFn: () => getAccountTotals(includeClosed),
  })
}

/** How many accounts exist, closed ones included: the cheap read behind the onboarding gate. */
export function useAccountCount() {
  return useQuery({ queryKey: accountKeys.count(), queryFn: getAccountCount })
}

export function useAccount(id: string | undefined) {
  return useQuery({
    queryKey: accountKeys.detail(id ?? ''),
    queryFn: () => (id ? getAccount(id) : Promise.reject(new Error('Missing account id.'))),
  })
}

export function useCreateAccount() {
  return useMutation({
    meta: { successMessage: 'accounts:toast.saved' },
    mutationFn: createAccount,
  })
}

export function useEditAccount() {
  return useMutation({
    meta: { successMessage: 'accounts:toast.updated' },
    mutationFn: ({ id, ...request }: UpdateAccountRequest & { id: string }) =>
      editAccount(id, request),
  })
}

export function useCloseAccount() {
  return useMutation({
    meta: { successMessage: 'accounts:toast.closed' },
    mutationFn: closeAccount,
  })
}

export function useDeleteAccount() {
  return useMutation({
    meta: { successMessage: 'accounts:toast.deleted' },
    mutationFn: deleteAccount,
  })
}
