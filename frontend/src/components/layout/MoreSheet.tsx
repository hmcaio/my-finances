import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Box, ButtonBase, Drawer } from '@mui/material'
import { NavFooterActions } from './NavFooterActions'
import { MORE_ITEMS, type NavKey } from './navItems'
import { FOCUS_RING_SX } from './navSx'
import { TAB_BAR_OFFSET } from './layoutSx'

/** The sheet, its backdrop and its root all stop above the tab bar, which stays in view. */
const ABOVE_TAB_BAR = { bottom: TAB_BAR_OFFSET } as const

const TILE_SX = {
  flexDirection: 'column',
  justifyContent: 'flex-start',
  gap: 0.75,
  minWidth: 0,
  px: 0.75,
  py: 1.75,
  borderRadius: '14px',
  bgcolor: 'raised',
  color: 'text.primary',
  fontFamily: 'inherit',
  fontSize: '0.75rem',
  fontWeight: 600,
  textAlign: 'center',
  '&[aria-current="page"]': { bgcolor: 'brandSoft', color: 'primary.main' },
  ...FOCUS_RING_SX,
} as const

interface MoreSheetProps {
  open: boolean
  activeKey: NavKey | undefined
  onClose: () => void
}

/** The destinations the tab bar has no room for, plus the footer actions. */
export function MoreSheet({ open, activeKey, onClose }: MoreSheetProps) {
  const { t } = useTranslation()

  return (
    <Drawer
      anchor="bottom"
      open={open}
      onClose={onClose}
      sx={ABOVE_TAB_BAR}
      slotProps={{
        backdrop: { sx: ABOVE_TAB_BAR },
        paper: {
          'aria-label': t('nav.more'),
          sx: {
            ...ABOVE_TAB_BAR,
            maxHeight: `calc(100% - ${TAB_BAR_OFFSET})`,
            borderRadius: '20px 20px 0 0',
            // MUI lightens a raised surface in dark mode; the sheet is plain paper.
            backgroundImage: 'none',
            gap: 1.75,
            px: 2,
            pt: 1.5,
            pb: 2.5,
          },
        },
      }}
    >
      <Box
        aria-hidden
        sx={{
          width: 40,
          height: 4,
          flexShrink: 0,
          alignSelf: 'center',
          borderRadius: '4px',
          bgcolor: 'divider',
        }}
      />
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 1.25 }}>
        {MORE_ITEMS.map((item) => (
          <ButtonBase
            key={item.key}
            component={Link}
            to={item.path}
            onClick={onClose}
            aria-current={item.key === activeKey ? 'page' : undefined}
            sx={TILE_SX}
          >
            <item.icon />
            {t(item.labelKey)}
          </ButtonBase>
        ))}
      </Box>
      <NavFooterActions variant="sheet" />
    </Drawer>
  )
}
