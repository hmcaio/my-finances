import { Link as RouterLink } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Box, Link as MuiLink } from '@mui/material'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'

export interface UpLinkTarget {
  /** The sub-page's menu parent: always the same place, not where the user came from. */
  to: string
  /** The parent's menu name (`nav.*`), already translated. */
  label: string
}

/** The one link from a sub-page up to its menu parent, above the title (issue #391). `PageHeader`
 * renders it for `back`; a page renders it alone while its record is loading or missing, so the
 * way out is always there. */
export function UpLink({ to, label }: UpLinkTarget) {
  const { t } = useTranslation()
  return (
    <Box sx={{ mb: 2 }}>
      <MuiLink
        component={RouterLink}
        to={to}
        underline="hover"
        // The visible text stays in the name; the sidebar's own "Accounts" link is not the same link.
        aria-label={t('upLink', { page: label })}
        sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}
      >
        <ArrowBackIcon fontSize="small" />
        {label}
      </MuiLink>
    </Box>
  )
}
