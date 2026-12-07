import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Button, IconButton, InputAdornment, Stack, TextField, Typography } from '@mui/material'
import VisibilityIcon from '@mui/icons-material/Visibility'
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff'
import { useLogin, useSession } from '../../api/auth/authQueries'
import { defaultErrorMessage } from '../../api/core/apiError'
import { ErrorAlert } from '../../components/feedback/ErrorAlert'
import { APP_NAME, Logo } from '../../components/brand/Logo'
import { PageSection } from '../../components/layout/PageSection'
import { useColorMode } from '../../providers/colorMode/useColorMode'
import { useLocale } from '../../providers/locale/useLocale'
import { HEADING_FONT } from '../../theme'
import type { LoginRedirectState } from './RequireAuth'

// Mirror the backend's LoginRequest bounds (username 100, password 256).
const MAX_USERNAME_LENGTH = 100
const MAX_PASSWORD_LENGTH = 256

/** Only ever an in-app path: a `from` that is not one falls back to the dashboard. */
function safeDestination(from: string | undefined): string {
  return from && from.startsWith('/') && !from.startsWith('//') && !from.startsWith('/login')
    ? from
    : '/'
}

/** Language and colour mode, which a signed-out visitor has no navigation to change from. */
function PreferenceLinks() {
  const { t } = useTranslation('common')
  const { locale, toggleLocale } = useLocale()
  const { mode, toggleMode } = useColorMode()
  const isPortuguese = locale === 'pt-BR'

  return (
    <Stack direction="row" sx={{ alignItems: 'center', color: 'text.secondary' }}>
      <Button
        size="small"
        color="inherit"
        onClick={toggleLocale}
        lang={isPortuguese ? 'en' : 'pt-BR'}
      >
        {isPortuguese ? t('language.english') : t('language.portuguese')}
      </Button>
      <span aria-hidden="true">·</span>
      <Button size="small" color="inherit" onClick={toggleMode}>
        {mode === 'dark' ? t('layout.lightMode') : t('layout.darkMode')}
      </Button>
    </Stack>
  )
}

/**
 * The `/login` route (F036, ADR 0029): the one page reachable without a session. Renders outside
 * `Layout` (no nav to show yet). A visit while already signed in goes straight to the app.
 *
 * Wrong credentials come back as a 401 whose body deliberately doesn't say which field was wrong,
 * so the message is one fixed sentence; a 429 (failed-attempt cooldown) uses the central
 * `PROBLEM_TYPE_MESSAGES` wording.
 */
export function LoginPage() {
  const { t } = useTranslation('auth')
  const location = useLocation()
  const navigate = useNavigate()
  const session = useSession()
  const login = useLogin()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const destination = safeDestination((location.state as LoginRedirectState | null)?.from)

  if (session.data?.authenticated) return <Navigate to={destination} replace />

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    // A failed sign-in must not leave it readable, and password managers expect a password field.
    setShowPassword(false)
    try {
      await login.mutateAsync({ username, password })
      void navigate(destination, { replace: true })
    } catch (err) {
      setError(defaultErrorMessage(err, { 401: t('login.invalidCredentials') }))
    }
  }

  return (
    <Stack
      sx={{
        minHeight: '100%',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 2.25,
        width: '100%',
        maxWidth: 432,
        mx: 'auto',
        px: 2,
        py: 4,
      }}
    >
      <Stack direction="row" sx={{ alignItems: 'center', gap: 1.5 }}>
        <Logo size={44} decorative />
        <Typography
          component="h1"
          sx={{ fontFamily: HEADING_FONT, fontWeight: 800, fontSize: '1.5rem' }}
        >
          {APP_NAME}
        </Typography>
      </Stack>
      <PageSection sx={{ width: '100%' }}>
        <Typography variant="h4" component="h2" sx={{ mb: 2, fontSize: '1.375rem' }}>
          {t('login.heading')}
        </Typography>
        <ErrorAlert message={error} onDismiss={() => setError(null)} />
        <Stack component="form" onSubmit={(event) => void handleSubmit(event)} sx={{ gap: 2 }}>
          <TextField
            label={t('login.usernameLabel')}
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            autoComplete="username"
            autoFocus
            required
            // An identifier, not prose: a phone keyboard must not capitalize or "fix" it.
            slotProps={{
              htmlInput: {
                maxLength: MAX_USERNAME_LENGTH,
                autoCapitalize: 'none',
                autoCorrect: 'off',
                spellCheck: false,
              },
            }}
          />
          <TextField
            label={t('login.passwordLabel')}
            type={showPassword ? 'text' : 'password'}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            required
            slotProps={{
              // Revealed, it is a text field: still no capitalizing, "fixing" or spell-checking.
              htmlInput: {
                maxLength: MAX_PASSWORD_LENGTH,
                autoCapitalize: 'none',
                autoCorrect: 'off',
                spellCheck: false,
              },
              input: {
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton
                      edge="end"
                      aria-label={showPassword ? t('login.conceal') : t('login.reveal')}
                      aria-pressed={showPassword}
                      onClick={() => setShowPassword((shown) => !shown)}
                      // A mouse click leaves the caret in the password field.
                      onMouseDown={(event) => event.preventDefault()}
                    >
                      {showPassword ? <VisibilityOffIcon /> : <VisibilityIcon />}
                    </IconButton>
                  </InputAdornment>
                ),
              },
            }}
          />
          <Button type="submit" variant="contained" size="large" disabled={login.isPending}>
            {login.isPending ? t('login.submitting') : t('login.submit')}
          </Button>
        </Stack>
      </PageSection>
      <PreferenceLinks />
    </Stack>
  )
}
