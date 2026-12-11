import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { translateSeedName } from '../../i18n/seedNames'
import type { Translate } from '../../i18n/translate'
import { API_KEY_ROOT, STALE_TIME } from '../core/queryClient'
import { useNameOrder } from '../core/useNameOrder'
import {
  createInstitution,
  deleteInstitution,
  getInstitutions,
  renameInstitution,
  type Institution,
  type UpdateInstitutionRequest,
} from './institutions'

export const institutionKeys = {
  all: [API_KEY_ROOT, 'institutions'] as const,
  list: () => [...institutionKeys.all, 'list'] as const,
}

const institutionLabel = (institution: Institution, t: Translate) =>
  translateSeedName('institutions', institution.name, t)

/** Every institution, by name; shared by the institutions page, the accounts page and every `InstitutionSelect`. */
export function useInstitutions() {
  return useQuery({
    queryKey: institutionKeys.list(),
    queryFn: getInstitutions,
    staleTime: STALE_TIME.reference,
    select: useNameOrder(institutionLabel),
  })
}

export function useCreateInstitution() {
  const queryClient = useQueryClient()
  return useMutation({
    meta: { successMessage: 'institutions:toast.saved' },
    mutationFn: createInstitution,
    // The caller selects the new row right away (`InstitutionSelect`), so hold the mutation open
    // until the list has it. `cancelRefetch: false` joins the refetch the global invalidation
    // already started instead of restarting it.
    onSuccess: () =>
      queryClient.refetchQueries({ queryKey: institutionKeys.list() }, { cancelRefetch: false }),
  })
}

export function useRenameInstitution() {
  return useMutation({
    meta: { successMessage: 'institutions:toast.updated' },
    mutationFn: ({ id, ...request }: UpdateInstitutionRequest & { id: string }) =>
      renameInstitution(id, request),
  })
}

export function useDeleteInstitution() {
  return useMutation({
    meta: { successMessage: 'institutions:toast.deleted' },
    mutationFn: deleteInstitution,
  })
}
