import { enUS, ptBR } from '@mui/material/locale'
import {
  createTheme,
  type PaletteMode,
  type PaletteOptions,
  type Theme,
} from '@mui/material/styles'

import type { Locale } from './providers/locale/useLocale'

export type Tone = 'teal' | 'rust' | 'blue' | 'gold' | 'violet' | 'grey'

/** A tinted background and the text that reads on it (avatars, chips). */
type Tones = Record<Tone, { background: string; text: string }>

declare module '@mui/material/styles' {
  interface Palette {
    /** A surface one step up from paper (the More sheet's tiles). */
    raised: string
    /** A faint wash of the brand colour behind a selected tile or chip. */
    brandSoft: string
    /** The border of a block that waits for the user. */
    gold: string
    navSelected: { background: string; text: string }
    tones: Tones
  }
  interface PaletteOptions {
    raised?: string
    brandSoft?: string
    gold?: string
    navSelected?: { background: string; text: string }
    tones?: Tones
  }
}

export const BODY_FONT = "'Inter Variable', system-ui, sans-serif"
export const HEADING_FONT = "'Manrope Variable', system-ui, sans-serif"

// F044: the palette of the redesign mocks (docs/features/_mocks/mocks.css). Dark has its own
// primary tint: the light one fails contrast on the dark background.
const PALETTES: Record<PaletteMode, PaletteOptions> = {
  light: {
    primary: { main: '#0F766E', contrastText: '#FFFFFF' },
    error: { main: '#B93815', contrastText: '#FFFFFF' },
    warning: { main: '#92400E' },
    background: { default: '#F6F7F9', paper: '#FFFFFF' },
    divider: '#E4E7EC',
    text: { primary: '#101828', secondary: '#475467' },
    raised: '#F2F4F7',
    brandSoft: '#E6F6F4',
    gold: '#F59E0B',
    navSelected: { background: '#E6F6F4', text: '#0F766E' },
    tones: {
      teal: { background: '#E6F6F4', text: '#0F766E' },
      rust: { background: '#FFF1EB', text: '#B93815' },
      blue: { background: '#EFF4FF', text: '#1D4ED8' },
      gold: { background: '#FEF3C7', text: '#92400E' },
      violet: { background: '#F4F3FF', text: '#5925DC' },
      grey: { background: '#F2F4F7', text: '#475467' },
    },
  },
  dark: {
    primary: { main: '#2DD4BF', contrastText: '#042F2E' },
    // Dark text on the rust colour, as on a filled destructive button (F049).
    error: { main: '#FDA29B', contrastText: '#2A0D06' },
    background: { default: '#0B1220', paper: '#121A2B' },
    divider: '#1F2A3F',
    text: { primary: '#F2F4F7', secondary: '#98A2B3' },
    raised: '#16233A',
    brandSoft: '#0F2A2A',
    gold: '#FBBF24',
    navSelected: { background: '#16233A', text: '#F2F4F7' },
    tones: {
      teal: { background: '#0F2A2A', text: '#2DD4BF' },
      rust: { background: '#4A1D12', text: '#FDA29B' },
      blue: { background: '#1E3A5F', text: '#93C5FD' },
      gold: { background: '#3F2E0B', text: '#FCD34D' },
      violet: { background: '#2E1F5E', text: '#C4B5FD' },
      grey: { background: '#16233A', text: '#98A2B3' },
    },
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

// MUI's own texts (Autocomplete's Open, Alert's Close) come from its locale bundle.
const MUI_LOCALES = { en: enUS, 'pt-BR': ptBR } satisfies Record<Locale, unknown>

/**
 * One palette definition shared by every later feature's components, exposed in both
 * light and dark modes via MUI's `palette.mode` (see F001 spec's "UI library" section).
 */
export function getTheme(mode: PaletteMode, locale: Locale = 'en'): Theme {
  const { breakpoints } = createTheme()
  const palette = PALETTES[mode]
  // Cards with a border and no shadow read the same in both modes.
  const outlinedSurface = {
    borderRadius: 16,
    boxShadow: 'none',
    border: `1px solid ${String(palette.divider)}`,
  }
  return createTheme(
    {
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
              // Dark mode's elevation overlay would lift a dialog off the card colour (F045 mocks).
              backgroundImage: 'none',
              borderRadius: 16,
              border: `1px solid ${String(palette.divider)}`,
              variants: [
                {
                  props: { fullScreen: true },
                  style: {
                    border: 0,
                    borderRadius: 0,
                    paddingBottom: 'env(safe-area-inset-bottom, 0px)',
                  },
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
    },
    MUI_LOCALES[locale],
  )
}
