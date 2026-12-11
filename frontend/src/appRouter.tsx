import { createBrowserRouter } from 'react-router-dom'
import { AppRoutes } from './App'
import { ErrorFallback } from './components/feedback/ErrorFallback'

/**
 * The app's data router, there for `<ScrollRestoration />` only: one catch-all route around the
 * `<Routes>` tables, no loaders or actions. Without `errorElement` a crash outside
 * `PageErrorBoundary` would show React Router's own page, message and stack included.
 */
export function createAppRouter() {
  return createBrowserRouter([
    { path: '*', element: <AppRoutes />, errorElement: <ErrorFallback /> },
  ])
}
