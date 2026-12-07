import { Link, Navigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Box, Tab, Tabs, Typography } from '@mui/material'
import { ErrorBoundary } from '../../components/feedback/ErrorBoundary'
import { PageContainer } from '../../components/layout/PageContainer'
import { VISUALLY_HIDDEN_SX } from '../../components/layout/layoutSx'
import { useIsMobile } from '../../hooks/useBreakpointBand'
import { CategoriesPage } from '../categories/CategoriesPage'
import { InstitutionsPage } from '../institutions/InstitutionsPage'
import { VehiclesPage } from '../vehicles/VehiclesPage'
import { PreferencesTab } from './PreferencesTab'
import { SystemValuesTab } from './SystemValuesTab'

const TABS = [
  {
    slug: 'categories',
    labelKey: 'settings.tabs.categories',
    Body: () => <CategoriesPage embedded />,
  },
  {
    slug: 'institutions',
    labelKey: 'settings.tabs.institutions',
    Body: () => <InstitutionsPage embedded />,
  },
  { slug: 'vehicles', labelKey: 'settings.tabs.vehicles', Body: () => <VehiclesPage embedded /> },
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
  const isMobile = useIsMobile()
  const current = TABS.find(({ slug }) => slug === tab)

  if (!current) return <Navigate replace to={`/settings/${TABS[0].slug}`} />

  return (
    <PageContainer>
      {/* The phone's top bar already shows the title; the h1 stays for the page outline. */}
      <Typography variant="h4" component="h1" sx={isMobile ? VISUALLY_HIDDEN_SX : { mb: 2 }}>
        {t('nav.settings')}
      </Typography>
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
