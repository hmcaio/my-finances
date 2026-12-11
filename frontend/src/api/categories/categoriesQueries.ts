import { useMutation, useQuery } from '@tanstack/react-query'
import { translateSeedName } from '../../i18n/seedNames'
import type { Translate } from '../../i18n/translate'
import { API_KEY_ROOT, STALE_TIME } from '../core/queryClient'
import { useNameOrder } from '../core/useNameOrder'
import {
  createCategory,
  deleteCategory,
  getCategories,
  renameCategory,
  type Category,
  type UpdateCategoryRequest,
} from './categories'

export const categoryKeys = {
  all: [API_KEY_ROOT, 'categories'] as const,
  list: () => [...categoryKeys.all, 'list'] as const,
}

const categoryLabel = (category: Category, t: Translate) =>
  translateSeedName('categories', category.name, t)

/** Every category, by name; shared by every page that resolves category names or offers a picker. */
export function useCategories() {
  return useQuery({
    queryKey: categoryKeys.list(),
    queryFn: getCategories,
    staleTime: STALE_TIME.reference,
    select: useNameOrder(categoryLabel),
  })
}

export function useCreateCategory() {
  return useMutation({
    meta: { successMessage: 'categories:toast.saved' },
    mutationFn: createCategory,
  })
}

export function useRenameCategory() {
  return useMutation({
    meta: { successMessage: 'categories:toast.updated' },
    mutationFn: ({ id, ...request }: UpdateCategoryRequest & { id: string }) =>
      renameCategory(id, request),
  })
}

export function useDeleteCategory() {
  return useMutation({
    meta: { successMessage: 'categories:toast.deleted' },
    mutationFn: deleteCategory,
  })
}
