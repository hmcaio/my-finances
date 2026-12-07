import type { PropsWithChildren } from 'react'
import { useLocation } from 'react-router-dom'
import { ErrorBoundary } from '../components/feedback/ErrorBoundary'

/**
 * Wraps the routed page (inside `Layout`, so the nav/theme survive a page crash). Keyed on the
 * pathname so navigating to another page resets a boundary that has already tripped. The Settings
 * tabs are one page: a new key would remount it and drop the focused tab (F044).
 */
export function PageErrorBoundary({ children }: PropsWithChildren) {
  const { pathname } = useLocation()
  const page = pathname.startsWith('/settings/') ? '/settings' : pathname
  return <ErrorBoundary key={page}>{children}</ErrorBoundary>
}
