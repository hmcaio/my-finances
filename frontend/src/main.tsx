import { StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import '@fontsource-variable/inter'
import '@fontsource-variable/manrope'
import './index.css'
import './i18n/i18n'
import App from './App'
import { createAppRouter } from './appRouter'
import { createQueryClient } from './api/core/queryClient'
import { lazyNamed } from './utils/lazyNamed'
import { installGlobalErrorLogging, reactRootErrorHandlers } from './utils/globalErrorLogging'

installGlobalErrorLogging()

const queryClient = createQueryClient()
// Outside React: `StrictMode` would build a spare router from a `useState` initializer.
const router = createAppRouter()

// Dev only: the `import.meta.env.DEV` guard is replaced by `false` in a production build, so the
// dynamic import (and the whole devtools package) is dropped from the bundle. Also off under
// Playwright (`VITE_E2E`, set only by `playwright.config.ts`'s dev server): its floating toggle
// button is fixed-position and can sit over a full-screen mobile dialog's own bottom-right button
// (e.g. a `ResponsiveFilterBar` sheet's "Done"), intercepting the click (F021).
const ReactQueryDevtools =
  import.meta.env.DEV && !import.meta.env.VITE_E2E
    ? lazyNamed(() => import('@tanstack/react-query-devtools'), 'ReactQueryDevtools')
    : null

createRoot(document.getElementById('root')!, reactRootErrorHandlers).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App router={router} />
      {ReactQueryDevtools && (
        <Suspense fallback={null}>
          <ReactQueryDevtools initialIsOpen={false} />
        </Suspense>
      )}
    </QueryClientProvider>
  </StrictMode>,
)
