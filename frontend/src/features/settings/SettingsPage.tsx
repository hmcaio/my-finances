import { useContext } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Box, Stack, Tab, Tabs, Typography } from '@mui/material'
import { ErrorBoundary } from '../../components/feedback/ErrorBoundary'
import { HelpButton } from '../../components/help/HelpButton'
import { PageContainer } from '../../components/layout/PageContainer'
import { TopBarSlotContext } from '../../components/layout/topBarSlot'
import { CategoriesPage } from '../categories/CategoriesPage'
import { InstitutionsPage } from '../institutions/InstitutionsPage'
import { VehiclesPage } from '../vehicles/VehiclesPage'
import { PreferencesTab } from './PreferencesTab'
import { SystemValuesTab } from './SystemValuesTab'

const TABS = [
  {
    slug: 'categories',
    labelKey: 'settings.tabs.categories',
    Body: CategoriesPage,
  },
  {
    slug: 'institutions',
    labelKey: 'settings.tabs.institutions',
    Body: InstitutionsPage,
  },
  { slug: 'vehicles', labelKey: 'settings.tabs.vehicles', Body: VehiclesPage },
  { slug: 'system-values', labelKey: 'settings.tabs.systemValues', Body: SystemValuesTab },
  { slug: 'preferences', labelKey: 'settings.tabs.preferences', Body: PreferencesTab },
] as const

const PANEL_ID = 'settings-panel'
const tabId = (slug: string) => `settings-tab-${slug}`

/**
 * The one Settings page (F044): a tab per address, so a deep link and the browser's back button
 * work. `/settings` and an unknown tab go to Categories.
 */
export function SettingsPage() {
  const { tab } = useParams()
  const { t } = useTranslation()
  const current = TABS.find(({ slug }) => slug === tab)
  // On a phone the top bar names the page and takes the help button: the title row is empty.
  const titledByTopBar = useContext(TopBarSlotContext) !== null

  if (!current) return <Navigate replace to={`/settings/${TABS[0].slug}`} />

  return (
    <PageContainer>
      <Stack
        direction="row"
        sx={{ alignItems: 'center', columnGap: 0.5, mb: titledByTopBar ? 0 : 2 }}
      >
        <Typography variant="h4" component="h1">
          {t('nav.settings')}
        </Typography>
        <HelpButton />
      </Stack>
      <Tabs
        value={current.slug}
        variant="scrollable"
        scrollButtons="auto"
        aria-label={t('nav.settings')}
        sx={{ mb: 3, borderBottom: 1, borderColor: 'divider' }}
      >
        {TABS.map(({ slug, labelKey }) => (
          <Tab
            key={slug}
            id={tabId(slug)}
            value={slug}
            label={t(labelKey)}
            component={Link}
            to={`/settings/${slug}`}
            preventScrollReset
            aria-controls={slug === current.slug ? PANEL_ID : undefined}
          />
        ))}
      </Tabs>
      <Box role="tabpanel" id={PANEL_ID} aria-labelledby={tabId(current.slug)}>
        {/* `PageErrorBoundary` treats the tabs as one page, so a crashed tab resets here. */}
        <ErrorBoundary key={current.slug}>
          <current.Body />
        </ErrorBoundary>
      </Box>
    </PageContainer>
  )
}
