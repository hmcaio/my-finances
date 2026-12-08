import { useTranslation } from 'react-i18next'
import { Box, Stack, Typography } from '@mui/material'
import { APP_NAME } from '../brand/Logo'
import { HEADING_FONT } from '../../theme'
import { BrandLink } from './BrandLink'
import type { NavItem } from './navItems'
import { TOP_BAR_HEIGHT } from './layoutSx'

/** The phone's header: the logo and where you are (a detail page shows its parent's name), with the
 * page's help button at the end (`slotRef`). */
export function PhoneTopBar({
  activeItem,
  slotRef,
}: {
  activeItem: NavItem | undefined
  slotRef: (slot: HTMLElement | null) => void
}) {
  const { t } = useTranslation()

  return (
    <Stack
      component="header"
      direction="row"
      sx={{
        position: 'sticky',
        top: 0,
        zIndex: (theme) => theme.zIndex.appBar,
        height: TOP_BAR_HEIGHT,
        flexShrink: 0,
        alignItems: 'center',
        gap: 1.25,
        px: 2,
        // Evens out the 1px border: 55px of content would centre everything on a half pixel.
        pt: '1px',
        bgcolor: 'background.default',
        borderBottom: 1,
        borderColor: 'divider',
      }}
    >
      <BrandLink size={28} />
      {/* Not a heading: each page keeps its own h1. */}
      <Typography
        noWrap
        sx={{ fontFamily: HEADING_FONT, fontWeight: 700, fontSize: '1.0625rem', minWidth: 0 }}
      >
        {activeItem ? t(activeItem.labelKey) : APP_NAME}
      </Typography>
      <Box ref={slotRef} sx={{ ml: 'auto', flexShrink: 0 }} />
    </Stack>
  )
}
