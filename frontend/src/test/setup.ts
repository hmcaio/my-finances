import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, beforeEach, vi, type MockInstance } from 'vitest'
import { server } from '../mocks/server'
import { resetStores } from '../mocks/store'
import { resetNotifications } from '../providers/notifications/notificationStore'
import i18n from '../i18n/i18n'

// Vitest global setup (wired via vite.config.ts's `test.setupFiles`, F015 spec): every test file
// gets jest-dom's matchers and the MSW server's lifecycle automatically, with no per-file import.
// `findBy*`/`waitFor` have their own 1s limit, which a loaded machine also exceeds.
configure({ asyncUtilTimeout: 4000 })

// jsdom has no layout and logs an error for `scrollTo`, which the router calls on every navigation.
window.scrollTo = () => {}

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => {
  // React Testing Library normally auto-registers this itself via a global `afterEach`, but that
  // only happens with Vitest's `globals: true` - this project keeps `globals` off (test functions
  // are imported explicitly, per the rest of the config), so unmount/reset the DOM ourselves.
  cleanup()
  server.resetHandlers()
  resetStores()
  // The toast store is module-level too: a message published by one test must not be on screen
  // (or already queued for a host) in the next.
  resetNotifications()
  // i18next is a module-level singleton, and vite.config.ts's `isolate: false` shares the module
  // graph across test files in a worker - a test that drives a LocaleProvider toggle (or calls
  // i18next.changeLanguage directly) would otherwise leak its language into every test that runs
  // after it, in any file. 'en' matches jsdom's default navigator.language, so this is also the
  // locale every pre-F033 assertion (hardcoded English text, dot-decimal numbers) still expects.
  void i18n.changeLanguage('en')
  // Same leak, the persistence side: a fresh LocaleProvider mount reads this key before falling
  // back to navigator.language, so a test that left 'pt-BR' here (toggling the header control, or
  // writing to localStorage directly) would silently flip every later test's LocaleProvider into
  // pt-BR - same class of bug `useColorMode.test.tsx`'s own `localStorage.clear()` guards against.
  localStorage.removeItem('my-finances:locale')
  // `isolate: false` shares `window` too: a stubbed `matchMedia` left behind makes MUI X pickers
  // take their touch (modal) variant in every later file. jsdom has none, so remove it.
  Reflect.deleteProperty(window, 'matchMedia')
})
afterAll(() => server.close())

// MUI warns (dev and test only) when a Select holds a value none of its options offers. The forms
// hold ids through `offeredOrEmpty` (src/utils/selectValue.ts, #347), so a new occurrence fails the
// test that causes it instead of joining the log noise.
let warnSpy: MockInstance<typeof console.warn>
beforeEach(() => {
  warnSpy = vi.spyOn(console, 'warn')
})
afterEach(() => {
  const found = warnSpy.mock.calls
    .map(([message]) => String(message))
    .filter((message) => message.includes('MUI: You have provided an out-of-range value'))
    .map((message) => message.split('\n')[0])
  warnSpy.mockRestore()
  if (found.length > 0) {
    throw new Error(`Select value with no option (use offeredOrEmpty): ${found.join(' | ')}`)
  }
})
