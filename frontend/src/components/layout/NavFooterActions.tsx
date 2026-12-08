import { useTranslation } from 'react-i18next'
import { Button, IconButton, Stack, Tooltip, Typography } from '@mui/material'
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined'
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined'
import LogoutIcon from '@mui/icons-material/Logout'
import { useLogout } from '../../api/auth/authQueries'
import { useColorMode } from '../../providers/colorMode/useColorMode'
import { useLocale } from '../../providers/locale/useLocale'

const SHEET_BUTTON_SX = { flex: 1, borderColor: 'divider' } as const

/**
 * Language, colour mode and log out. `row` is the sidebar's footer, `column` the rail's, and
 * `sheet` the More sheet's, where the buttons say what they do instead of showing an icon.
 */
export function NavFooterActions({ variant }: { variant: 'row' | 'column' | 'sheet' }) {
  const { mode, toggleMode } = useColorMode()
  const { locale, toggleLocale } = useLocale()
  const { t } = useTranslation()
  const logout = useLogout()
  const isPortuguese = locale === 'pt-BR'
  const isDark = mode === 'dark'

  if (variant === 'sheet') {
    return (
      <Stack direction="row" sx={{ gap: 1 }}>
        <Button
          variant="outlined"
          color="inherit"
          onClick={toggleLocale}
          lang={isPortuguese ? 'en' : 'pt-BR'}
          sx={SHEET_BUTTON_SX}
        >
          {isPortuguese ? t('language.english') : t('language.portuguese')}
        </Button>
        <Button variant="outlined" color="inherit" onClick={toggleMode} sx={SHEET_BUTTON_SX}>
          {isDark ? t('layout.lightMode') : t('layout.darkMode')}
        </Button>
        {/* F036: ends the session; the route guard then sends the user to /login. */}
        <Button
          variant="outlined"
          color="inherit"
          onClick={() => logout.mutate()}
          disabled={logout.isPending}
          sx={SHEET_BUTTON_SX}
        >
          {t('layout.logout')}
        </Button>
      </Stack>
    )
  }

  const languageLabel = isPortuguese
    ? t('language.switchToEnglish')
    : t('language.switchToPortuguese')
  const placement = variant === 'column' ? 'right' : 'top'
  return (
    <Stack
      direction={variant}
      sx={{ gap: 0.5, alignItems: 'center', color: 'text.secondary', flexShrink: 0 }}
    >
      <Tooltip title={languageLabel} placement={placement}>
        <IconButton color="inherit" onClick={toggleLocale}>
          {/* The inherited 1.5 gives 19.5px, which puts the rail's footer on half pixels. */}
          <Typography
            component="span"
            sx={{ width: 24, fontSize: '0.8125rem', lineHeight: '20px', fontWeight: 700 }}
          >
            {isPortuguese ? 'EN' : 'PT'}
          </Typography>
        </IconButton>
      </Tooltip>
      <Tooltip
        title={isDark ? t('layout.switchToLightMode') : t('layout.switchToDarkMode')}
        placement={placement}
        describeChild
      >
        <IconButton color="inherit" onClick={toggleMode} aria-label={t('layout.toggleDarkMode')}>
          {isDark ? <LightModeOutlinedIcon /> : <DarkModeOutlinedIcon />}
        </IconButton>
      </Tooltip>
      <Tooltip title={t('layout.logout')} placement={placement} describeChild>
        {/* A disabled button fires no events for the tooltip, so the span carries them. */}
        <Stack component="span" sx={{ ml: variant === 'row' ? 'auto' : 0 }}>
          <IconButton
            color="inherit"
            onClick={() => logout.mutate()}
            disabled={logout.isPending}
            aria-label={t('layout.logout')}
          >
            <LogoutIcon />
          </IconButton>
        </Stack>
      </Tooltip>
    </Stack>
  )
}
