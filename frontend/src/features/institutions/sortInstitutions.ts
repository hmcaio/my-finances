import type { Institution } from '../../api/institutions/institutions'

/**
 * Display order for institutions: the built-in "No institution" row first (it is the default and
 * the fallback, so it stays findable whatever it is renamed to), then the rest in the order they
 * arrive. `useInstitutions` hands them over by the name on screen, in the app's language; the sort
 * is stable, so that order survives.
 */
export function sortInstitutions(institutions: Institution[]): Institution[] {
  return [...institutions].sort((a, b) => {
    if (a.builtIn !== b.builtIn) return a.builtIn ? -1 : 1
    return 0
  })
}
