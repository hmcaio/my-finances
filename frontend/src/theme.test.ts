import { describe, expect, it } from 'vitest'
import { getTheme } from './theme'

describe('getTheme', () => {
  it.each(['MuiIconButton', 'MuiButton', 'MuiListItemButton'] as const)(
    'gives %s a 44px minimum target on coarse pointers only',
    (component) => {
      const root = getTheme('light').components?.[component]?.styleOverrides?.root as Record<
        string,
        unknown
      >

      expect(root['@media (pointer: coarse)']).toEqual({ minHeight: 44, minWidth: 44 })
      expect(root).not.toHaveProperty('minHeight')
    },
  )

  it('turns the Collapse transition off under prefers-reduced-motion', () => {
    const root = getTheme('light').components?.MuiCollapse?.styleOverrides?.root as Record<
      string,
      unknown
    >

    expect(root['@media (prefers-reduced-motion: reduce)']).toEqual({ transition: 'none' })
  })

  it('turns the Skeleton animation off under prefers-reduced-motion', () => {
    const root = getTheme('light').components?.MuiSkeleton?.styleOverrides?.root as Record<
      string,
      unknown
    >

    expect(root['@media (prefers-reduced-motion: reduce)']).toEqual({
      animation: 'none',
      '&::after': { animation: 'none' },
    })
  })

  // F044: the palette of the redesign mocks. Dark has its own primary tint for contrast.
  it.each([
    {
      mode: 'light',
      primary: '#0F766E',
      error: '#B93815',
      background: '#F6F7F9',
      paper: '#FFFFFF',
      divider: '#E4E7EC',
      text: '#101828',
      textSecondary: '#475467',
    },
    {
      mode: 'dark',
      primary: '#2DD4BF',
      error: '#FDA29B',
      background: '#0B1220',
      paper: '#121A2B',
      divider: '#1F2A3F',
      text: '#F2F4F7',
      textSecondary: '#98A2B3',
    },
  ] as const)('uses the $mode palette', ({ mode, ...expected }) => {
    const { palette } = getTheme(mode)

    expect(palette.primary.main).toBe(expected.primary)
    expect(palette.secondary.main).toBe('#FBBF24')
    expect(palette.error.main).toBe(expected.error)
    expect(palette.background.default).toBe(expected.background)
    expect(palette.background.paper).toBe(expected.paper)
    expect(palette.divider).toBe(expected.divider)
    expect(palette.text.primary).toBe(expected.text)
    expect(palette.text.secondary).toBe(expected.textSecondary)
  })

  // Issue #353: MUI's default orange is 3.1:1 on white, too faint for status text.
  it('uses a dark amber for warnings in light mode', () => {
    expect(getTheme('light').palette.warning.main).toBe('#92400E')
  })

  it.each(['h1', 'h2', 'h3', 'h4'] as const)('sets %s in Manrope, bold', (variant) => {
    const { typography } = getTheme('light')

    expect(typography[variant].fontFamily).toBe("'Manrope Variable', system-ui, sans-serif")
    expect(Number(typography[variant].fontWeight)).toBeGreaterThanOrEqual(700)
  })

  it.each(['body1', 'body2', 'button', 'h6'] as const)('sets %s in Inter', (variant) => {
    expect(getTheme('light').typography[variant].fontFamily).toBe(
      "'Inter Variable', system-ui, sans-serif",
    )
  })

  it.each(['body1', 'body2', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'] as const)(
    'gives %s tabular figures, so columns of amounts line up',
    (variant) => {
      expect(getTheme('light').typography[variant].fontVariantNumeric).toBe('tabular-nums')
    },
  )

  it('gives table cells tabular figures', () => {
    const root = getTheme('light').components?.MuiTableCell?.styleOverrides?.root

    expect(root).toMatchObject({ fontVariantNumeric: 'tabular-nums' })
  })

  it('rounds shapes by 10px, and outlined surfaces by 16px with a border and no shadow', () => {
    const theme = getTheme('dark')
    const surface = { borderRadius: 16, boxShadow: 'none', border: '1px solid #1F2A3F' }

    expect(theme.shape.borderRadius).toBe(10)
    expect(theme.components?.MuiPaper?.styleOverrides?.outlined).toEqual(surface)
    expect(theme.components?.MuiCard?.styleOverrides?.root).toEqual({
      variants: [{ props: { variant: 'outlined' }, style: surface }],
    })
  })

  it("takes MUI's own texts from the pt-BR locale (issue #379)", () => {
    const { components } = getTheme('light', 'pt-BR')

    expect(components?.MuiAutocomplete?.defaultProps?.openText).toBe('Abrir')
    expect(components?.MuiAlert?.defaultProps?.closeText).toBe('Fechar')
  })
})
