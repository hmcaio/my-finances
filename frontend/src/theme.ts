import {
  createTheme,
  type PaletteMode,
  type PaletteOptions,
  type Theme,
} from '@mui/material/styles'

declare module '@mui/material/styles' {
  interface Palette {
    /** A surface one step up from paper (the More sheet's tiles). */
    raised: string
    /** A faint wash of the brand colour behind a selected tile or chip. */
    brandSoft: string
    navSelected: { background: string; text: string }
  }
  interface PaletteOptions {
    raised?: string
    brandSoft?: string
    navSelected?: { background: string; text: string }
  }
}

export const BODY_FONT = "'Inter Variable', system-ui, sans-serif"
export const HEADING_FONT = "'Manrope Variable', system-ui, sans-serif"

// F044: the palette of the redesign mocks (docs/features/_mocks/mocks.css). Dark has its own
// primary tint: the light one fails contrast on the dark background.
const PALETTES: Record<PaletteMode, PaletteOptions> = {
  light: {
    primary: { main: '#0F766E', contrastText: '#FFFFFF' },
    error: { main: '#B93815' },
    background: { default: '#F6F7F9', paper: '#FFFFFF' },
    divider: '#E4E7EC',
    text: { primary: '#101828', secondary: '#475467' },
    raised: '#F2F4F7',
    brandSoft: '#E6F6F4',
    navSelected: { background: '#E6F6F4', text: '#0F766E' },
  },
  dark: {
    primary: { main: '#2DD4BF', contrastText: '#042F2E' },
    error: { main: '#FDA29B' },
    background: { default: '#0B1220', paper: '#121A2B' },
    divider: '#1F2A3F',
    text: { primary: '#F2F4F7', secondary: '#98A2B3' },
    raised: '#16233A',
    brandSoft: '#0F2A2A',
    navSelected: { background: '#16233A', text: '#F2F4F7' },
  },
}

const COARSE_POINTER_TARGET = {
  '@media (pointer: coarse)': { minHeight: 44, minWidth: 44 },
}

/** Lines columns of amounts up without a monospace face. */
const TABULAR_NUMS = { fontVariantNumeric: 'tabular-nums' } as const

const HEADING = {
  ...TABULAR_NUMS,
  fontFamily: HEADING_FONT,
  fontWeight: 800,
  letterSpacing: '-0.01em',
} as const

/**
 * One palette definition shared by every later feature's components, exposed in both
 * light and dark modes via MUI's `palette.mode` (see F001 spec's "UI library" section).
 */
export function getTheme(mode: PaletteMode): Theme {
  const { breakpoints } = createTheme()
  const palette = PALETTES[mode]
  // Cards with a border and no shadow read the same in both modes.
  const outlinedSurface = {
    borderRadius: 16,
    boxShadow: 'none',
    border: `1px solid ${String(palette.divider)}`,
  }
  return createTheme({
    palette: { mode, secondary: { main: '#FBBF24' }, ...palette },
    shape: { borderRadius: 10 },
    typography: {
      fontFamily: BODY_FONT,
      h1: HEADING,
      h2: HEADING,
      h3: HEADING,
      // The page title of every page (`PageHeader`).
      h4: { ...HEADING, fontSize: '1.75rem', [breakpoints.down('sm')]: { fontSize: '1.375rem' } },
      h5: TABULAR_NUMS,
      h6: TABULAR_NUMS,
      body1: TABULAR_NUMS,
      body2: TABULAR_NUMS,
      button: { textTransform: 'none', fontWeight: 600 },
    },
    components: {
      // Touch devices (not merely narrow windows) get 44px minimum targets; desktop density is
      // unchanged (F021).
      MuiIconButton: { styleOverrides: { root: COARSE_POINTER_TARGET } },
      MuiButton: { styleOverrides: { root: COARSE_POINTER_TARGET } },
      MuiListItemButton: { styleOverrides: { root: COARSE_POINTER_TARGET } },
      MuiPaper: { styleOverrides: { outlined: outlinedSurface } },
      MuiCard: {
        styleOverrides: {
          root: { variants: [{ props: { variant: 'outlined' }, style: outlinedSurface }] },
        },
      },
      MuiTableCell: { styleOverrides: { root: TABULAR_NUMS } },
      // A full-screen dialog's buttons stay above the home indicator (`viewport-fit=cover`).
      MuiDialog: {
        styleOverrides: {
          paper: {
            variants: [
              {
                props: { fullScreen: true },
                style: { paddingBottom: 'env(safe-area-inset-bottom, 0px)' },
              },
            ],
          },
        },
      },
      // The expandable tablet row (`ResponsiveTable`) slides open with Collapse.
      MuiCollapse: {
        styleOverrides: {
          root: { '@media (prefers-reduced-motion: reduce)': { transition: 'none' } },
        },
      },
      // MUI's pulse/wave animations ignore prefers-reduced-motion on their own.
      MuiSkeleton: {
        styleOverrides: {
          root: {
            '@media (prefers-reduced-motion: reduce)': {
              animation: 'none',
              '&::after': { animation: 'none' },
            },
          },
        },
      },
    },
  })
}
