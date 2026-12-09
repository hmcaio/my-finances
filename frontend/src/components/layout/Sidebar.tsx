import { useId } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  Box,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Stack,
  Typography,
} from '@mui/material'
import { BrandLink } from './BrandLink'
import { NavFooterActions } from './NavFooterActions'
import { NAV_GROUPS, NAV_ITEMS, type NavKey } from './navItems'
import { CURRENT_ITEM_SX } from './navSx'
import { SIDEBAR_WIDTH } from './layoutSx'

const GROUP_HEADING_SX = {
  px: 1.5,
  pb: 0.75,
  color: 'text.secondary',
  fontSize: '0.6875rem',
  // The inherited 1.5 gives 16.5px, which puts the icons below on half pixels.
  lineHeight: '16px',
  fontWeight: 600,
  letterSpacing: '0.06em',
  textTransform: 'uppercase',
} as const

const ITEM_SX = {
  gap: 1.5,
  minHeight: 36,
  px: 1.5,
  py: 0.5,
  borderRadius: 1,
  color: 'text.secondary',
  fontWeight: 500,
  ...CURRENT_ITEM_SX,
} as const

// The inherited 1.43 gives 20.02px, which puts the icons below on fractional pixels.
const ITEM_LABEL_SX = { fontWeight: 'inherit', lineHeight: '20px' } as const

/** The desktop navigation (`lg` and up, ADR 0039): grouped destinations, actions at the foot. */
export function Sidebar({ activeKey }: { activeKey: NavKey | undefined }) {
  const { t } = useTranslation()
  const headingId = useId()

  return (
    <Stack
      component="nav"
      aria-label={t('nav.main')}
      data-nav="sidebar"
      sx={{
        width: SIDEBAR_WIDTH,
        flexShrink: 0,
        position: 'sticky',
        top: 0,
        height: '100dvh',
        overflowY: 'auto',
        gap: 2,
        px: 1.75,
        pt: 2.5,
        pb: 'calc(20px + env(safe-area-inset-bottom, 0px))',
        bgcolor: 'background.paper',
        borderRight: 1,
        borderColor: 'divider',
      }}
    >
      <Box sx={{ px: 1 }}>
        <BrandLink size={32} wordmark />
      </Box>
      {NAV_GROUPS.map((group) => {
        const labelId = group.labelKey ? `${headingId}-${group.key}` : undefined
        return (
          <Box key={group.key}>
            {group.labelKey && (
              <Typography id={labelId} sx={GROUP_HEADING_SX}>
                {t(group.labelKey)}
              </Typography>
            )}
            <List disablePadding aria-labelledby={labelId}>
              {NAV_ITEMS.filter((item) => item.group === group.key).map((item) => (
                <ListItem key={item.key} disablePadding sx={{ mb: 0.25 }}>
                  <ListItemButton
                    component={Link}
                    to={item.path}
                    aria-current={item.key === activeKey ? 'page' : undefined}
                    sx={ITEM_SX}
                  >
                    <ListItemIcon sx={{ minWidth: 0, color: 'inherit' }}>
                      <item.icon fontSize="small" />
                    </ListItemIcon>
                    <ListItemText
                      primary={t(item.labelKey)}
                      slotProps={{ primary: { variant: 'body2', sx: ITEM_LABEL_SX } }}
                    />
                  </ListItemButton>
                </ListItem>
              ))}
            </List>
          </Box>
        )
      })}
      <Box sx={{ mt: 'auto', pt: 1.5, borderTop: 1, borderColor: 'divider' }}>
        <NavFooterActions variant="row" />
      </Box>
    </Stack>
  )
}
