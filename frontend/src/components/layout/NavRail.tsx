import { Fragment } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Box, Divider, IconButton, Stack, Tooltip } from '@mui/material'
import { BrandLink } from './BrandLink'
import { NavFooterActions } from './NavFooterActions'
import { NAV_GROUPS, NAV_ITEMS, type NavKey } from './navItems'
import { CURRENT_ITEM_SX } from './navSx'
import { RAIL_WIDTH } from './layoutSx'

const ITEM_SX = {
  width: 48,
  minHeight: 44,
  flexShrink: 0,
  borderRadius: 1,
  color: 'text.secondary',
  ...CURRENT_ITEM_SX,
} as const

const SEPARATOR_SX = { width: 32, my: 0.5 } as const

/** The tablet navigation (`sm` to `lg`, ADR 0039): icons only, each named by its tooltip. */
export function NavRail({ activeKey }: { activeKey: NavKey | undefined }) {
  const { t } = useTranslation()

  return (
    <Stack
      component="nav"
      aria-label={t('nav.main')}
      data-nav="rail"
      sx={{
        width: RAIL_WIDTH,
        flexShrink: 0,
        position: 'sticky',
        top: 0,
        height: '100dvh',
        overflowY: 'auto',
        alignItems: 'center',
        gap: 0.5,
        pt: 2,
        pb: 'calc(16px + env(safe-area-inset-bottom, 0px))',
        bgcolor: 'background.paper',
        borderRight: 1,
        borderColor: 'divider',
      }}
    >
      <BrandLink size={36} />
      {NAV_GROUPS.map((group) => (
        <Fragment key={group.key}>
          <Divider sx={SEPARATOR_SX} />
          {NAV_ITEMS.filter((item) => item.group === group.key).map((item) => (
            <Tooltip key={item.key} title={t(item.labelKey)} placement="right">
              <IconButton
                component={Link}
                to={item.path}
                aria-current={item.key === activeKey ? 'page' : undefined}
                sx={ITEM_SX}
              >
                <item.icon fontSize="small" />
              </IconButton>
            </Tooltip>
          ))}
        </Fragment>
      ))}
      <Box sx={{ mt: 'auto' }}>
        <NavFooterActions variant="column" />
      </Box>
    </Stack>
  )
}
