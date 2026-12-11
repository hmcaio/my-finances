import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import pluginQuery from '@tanstack/eslint-plugin-query'
import prettierConfig from 'eslint-config-prettier'

const useBreakpointMessage =
  'Use hooks/useBreakpointBand (or theme.breakpoints in sx) instead of a raw useMediaQuery.'

const rawMediaQueryImports = [
  { name: '@mui/material', importNames: ['useMediaQuery'], message: useBreakpointMessage },
  { name: '@mui/material/useMediaQuery', message: useBreakpointMessage },
  { name: '@mui/system', importNames: ['useMediaQuery'], message: useBreakpointMessage },
  { name: '@mui/system/useMediaQuery', message: useBreakpointMessage },
]

const rawQueryImport = {
  name: '@tanstack/react-query',
  importNames: ['useQuery', 'useQueries', 'useInfiniteQuery', 'useSuspenseQuery', 'useMutation'],
  message:
    'Use the area hooks from src/api/<area>/<area>Queries instead of a raw query hook (F019).',
}

const layoutRestrictions = [
  {
    selector:
      "JSXAttribute[name.name='sx'] :matches(Property[key.name='display'], Property[key.value='display'])[value.value='flex']",
    message:
      'Use <Stack> (direction="row" for a row, gap in sx) instead of display: \'flex\' in sx.',
  },
  {
    selector:
      "JSXOpeningElement[name.name='Typography'] > JSXAttribute[name.name='color'] Literal[value=/\\./]",
    message:
      "Typography's color prop ignores a dotted palette path: use sx={{ color: 'text.secondary' }}.",
  },
]

const dateFormatMessage =
  'Write a date with a named helper from src/i18n/format.ts (formatDate, formatMonthYear, formatDateTime, ...), not your own Intl options (issue #381).'

const dateRestrictions = [
  {
    selector: "MemberExpression[object.name='Intl'][property.name='DateTimeFormat']",
    message: dateFormatMessage,
  },
  {
    selector: "TSQualifiedName[left.name='Intl'][right.name='DateTimeFormatOptions']",
    message: dateFormatMessage,
  },
  {
    selector: 'CallExpression[callee.property.name=/^toLocale(Date|Time)?String$/]',
    message: dateFormatMessage,
  },
  {
    selector: 'Property[key.name=/^(dateStyle|timeStyle)$/]',
    message: dateFormatMessage,
  },
]

export default tseslint.config(
  {
    ignores: [
      'dist',
      'src/api/generated',
      'test-results',
      'coverage',
      'playwright-report',
      'e2e-results',
    ],
  },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      // Everything logs through src/utils/logger.ts (F016, ADR 0011) - the override below is the
      // only place allowed to touch console.
      'no-console': 'error',
    },
  },
  {
    files: ['src/utils/logger.ts'],
    rules: { 'no-console': 'off' },
  },
  ...pluginQuery.configs['flat/recommended'],
  {
    // Breakpoint logic (F021, ADR 0019): `hooks/useBreakpointBand` is the only place that reads
    // viewport width (`Layout`'s nav switch at `lg` uses it too). Everything else uses the hook or
    // `theme.breakpoints` in `sx`. Features and components get this same restriction again below,
    // because a later `no-restricted-imports` entry replaces an earlier one for its files.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/hooks/useBreakpointBand.ts'],
    rules: {
      'no-restricted-imports': ['error', { paths: rawMediaQueryImports }],
    },
  },
  {
    // Layering (F019, ADR 0016): feature code reaches the backend only through the `<area>Queries`
    // hooks, never by calling an `src/api/<area>/<area>` HTTP function itself and never with a raw
    // `useQuery`/`useMutation` (a hand-built key breaks request sharing). Types and constants can
    // still be imported from the area module. `importNamePattern` lists the verbs the area
    // modules' HTTP functions start with, plus `login`/`logout`: a new verb must be added here.
    files: ['src/features/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [...rawMediaQueryImports, rawQueryImport],
          patterns: [
            {
              group: [
                '**/api/*/*',
                '!**/api/*/*Queries',
                '!**/api/core/apiError',
                '!**/api/core/queryClient',
              ],
              importNamePattern:
                '^(get|create|rename|delete|edit|update|close|set|record|stop|reactivate|dismiss|confirm|download)[A-Z]|^(login|logout)$',
              message:
                'Call the area hooks from src/api/<area>/<area>Queries instead of the HTTP function (F019).',
            },
          ],
        },
      ],
    },
  },
  {
    // Shared components get the same raw-query ban as features: a component that needs data takes
    // it from an area hook.
    files: ['src/components/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', { paths: [...rawMediaQueryImports, rawQueryImport] }],
    },
  },
  {
    // Layout (issue #340): a flex row or column is a `Stack` (`direction="row"`, `gap` in `sx`),
    // not a `Box` hand-built with `display: 'flex'`. Tests assert the emitted CSS, so they keep it.
    // Colour (issue #353): `Typography`'s `color` prop silently ignores a dotted palette path.
    files: ['src/**/*.tsx'],
    ignores: ['**/*.test.tsx'],
    rules: { 'no-restricted-syntax': ['error', ...layoutRestrictions] },
  },
  {
    // Dates (issue #381): a feature or shared component writes a date through a named helper of
    // `i18n/format.ts`, never its own `Intl` options. This block repeats the layout selectors,
    // because a later `no-restricted-syntax` entry replaces an earlier one for its files.
    files: ['src/features/**/*.{ts,tsx}', 'src/components/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}'],
    rules: { 'no-restricted-syntax': ['error', ...layoutRestrictions, ...dateRestrictions] },
  },
  {
    // A split test file's shared helpers mix probe components with functions; never hot-reloaded.
    files: ['**/*.testSupport.tsx'],
    rules: { 'react-refresh/only-export-components': 'off' },
  },
  prettierConfig,
)
