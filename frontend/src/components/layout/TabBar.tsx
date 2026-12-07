import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Box, ButtonBase } from '@mui/material'
import MoreHorizIcon from '@mui/icons-material/MoreHoriz'
import { TAB_BAR_ITEMS, type NavKey } from './navItems'
import { FOCUS_RING_SX } from './navSx'
import { TAB_BAR_OFFSET } from './layoutSx'

const TAB_SX = {
  flexDirection: 'column',
  gap: 0.375,
  minWidth: 0,
  color: 'text.secondary',
  fontFamily: 'inherit',
  fontSize: '0.6875rem',
  fontWeight: 500,
  '&[aria-current], &[aria-expanded="true"]': { color: 'primary.main', fontWeight: 600 },
  ...FOCUS_RING_SX,
} as const

interface TabBarProps {
  activeKey: NavKey | undefined
  moreOpen: boolean
  onMore: () => void
  /** A tab was followed, the current page's included, which changes no URL. */
  onNavigate: () => void
}

/** The phone's navigation (ADR 0039): three destinations and More for the rest. */
export function TabBar({ activeKey, moreOpen, onMore, onNavigate }: TabBarProps) {
  const { t } = useTranslation()
  // More stands for the current page when no tab does.
  const inMore = activeKey !== undefined && !TAB_BAR_ITEMS.some((item) => item.key === activeKey)

  return (
    <Box
      component="nav"
      aria-label={t('nav.main')}
      data-nav="tabbar"
      sx={{
        position: 'fixed',
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: (theme) => theme.zIndex.appBar,
        display: 'grid',
        gridTemplateColumns: 'repeat(4, 1fr)',
        height: TAB_BAR_OFFSET,
        pb: 'env(safe-area-inset-bottom, 0px)',
        bgcolor: 'background.paper',
        borderTop: 1,
        borderColor: 'divider',
      }}
    >
      {TAB_BAR_ITEMS.map((item) => (
        <ButtonBase
          key={item.key}
          component={Link}
          to={item.path}
          onClick={onNavigate}
          aria-current={item.key === activeKey ? 'page' : undefined}
          sx={TAB_SX}
        >
          <item.icon fontSize="small" />
          {item.key === 'dashboard' ? t('nav.home') : t(item.labelKey)}
        </ButtonBase>
      ))}
      <ButtonBase
        onClick={onMore}
        aria-haspopup="dialog"
        aria-expanded={moreOpen}
        aria-current={inMore ? 'true' : undefined}
        sx={TAB_SX}
      >
        <MoreHorizIcon fontSize="small" />
        {t('nav.more')}
      </ButtonBase>
    </Box>
  )
}
