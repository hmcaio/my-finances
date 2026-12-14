/** Shared `sx` values that several features repeated inline. Use a constant for a value that is the
 * same everywhere; a one-off spacing prop (`mb: 3`) stays inline. */

/** Padding of an outlined page section: tighter on phones (F021). `PageSection` applies it. */
export const SECTION_PADDING = { xs: 2, sm: 3 }

/** Off screen but still in the accessibility tree and the tab order. `1px`, not a bare number,
 * because `width: 1` means 100%. */
export const VISUALLY_HIDDEN_SX = {
  position: 'absolute',
  width: '1px',
  height: '1px',
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  clipPath: 'inset(50%)',
  whiteSpace: 'nowrap',
} as const

/** Long unbroken text (a description, a name) wraps at any point instead of widening its container,
 * which would overflow a 360px viewport. Spread it to add more: `{ ...WRAP_ANYWHERE, mb: 2 }`. */
export const WRAP_ANYWHERE = { overflowWrap: 'anywhere' } as const

/** Minimum width of a compact `Select` in a filter row or a form, so its label stays readable. */
export const SELECT_MIN_WIDTH = { minWidth: 160 } as const

/** `SELECT_MIN_WIDTH` for a `Select` whose options are user-entered names (accounts, categories,
 * products) or whose placeholder is longer than ~14 characters ("Todas as categorias"). */
export const SELECT_MIN_WIDTH_WIDE = { minWidth: 180 } as const

/** A `FormGrid` child that spans every column (a long field). */
export const FORM_GRID_FULL_ROW = { gridColumn: '1 / -1' } as const

/** The shell's fixed sizes (F044, ADR 0039), so the page and the toast clear them without measuring:
 * the sidebar (from `lg`), the icon rail (`sm` to `lg`), and below `sm` the top and tab bars. The tab
 * bar grows by `env(safe-area-inset-bottom)`. */
export const SIDEBAR_WIDTH = 248
export const RAIL_WIDTH = 72
export const TOP_BAR_HEIGHT = 56
/** The help panel from `sm` up (F047); below that it takes the whole screen. */
export const HELP_PANEL_WIDTH = 360
export const TAB_BAR_HEIGHT = 64
export const TAB_BAR_OFFSET = `calc(${TAB_BAR_HEIGHT}px + env(safe-area-inset-bottom, 0px))`
