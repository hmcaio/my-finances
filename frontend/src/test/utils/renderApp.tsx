import { onTestFinished } from 'vitest'
import App from '../../App'
import { createAppRouter } from '../../appRouter'
import { renderWithQueryClient } from './renderWithQueryClient'

/** The whole app with its own router, as `main.tsx` builds it: set the URL before calling. */
export function renderApp() {
  const router = createAppRouter()
  onTestFinished(() => router.dispose())
  return renderWithQueryClient(<App router={router} />)
}
