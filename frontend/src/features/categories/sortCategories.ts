import type { Category } from '../../api/categories/categories'

/**
 * Display order for categories: expenses before income, and within a type the built-in fallback
 * row first (it is the row to reach for when nothing else fits, so it stays findable whatever it
 * is renamed to), then the rest in the order they arrive. `useCategories` hands them over by the
 * name on screen, in the app's language; the sort is stable, so that order survives within a group.
 */
export function sortCategories(categories: Category[]): Category[] {
  return [...categories].sort((a, b) => {
    if (a.type !== b.type) return a.type === 'EXPENSE' ? -1 : 1
    if (a.builtIn !== b.builtIn) return a.builtIn ? -1 : 1
    return 0
  })
}
