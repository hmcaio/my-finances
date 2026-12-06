/**
 * The id a controlled MUI `Select` may hold: `id` when `options` offers it, else `''` (the
 * placeholder). A value with no option makes MUI warn "out-of-range value", which happens while
 * the options load, when an edited row's id is one the list leaves out, and when a pick removes
 * its own option.
 */
export function offeredOrEmpty(options: ReadonlyArray<{ id: string }> | undefined, id: string) {
  return options?.some((o) => o.id === id) ? id : ''
}
