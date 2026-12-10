import { Alert, Button } from '@mui/material'
import i18n from '../../i18n/i18n'

/**
 * What a crashed render shows (F016, ADR 0011): in place of a page (`ErrorBoundary`) or, for a
 * crash outside that, of the whole app (the router's `errorElement`). Reads the `i18next` singleton
 * (ADR 0027) so it depends on no provider.
 */
export function ErrorFallback() {
  return (
    <Alert
      severity="error"
      action={
        <Button color="inherit" size="small" onClick={() => window.location.reload()}>
          {i18n.t('errorBoundary.reload')}
        </Button>
      }
    >
      {i18n.t('errorBoundary.message')}
    </Alert>
  )
}
