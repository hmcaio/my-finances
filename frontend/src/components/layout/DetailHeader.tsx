import { useState, type ReactNode } from 'react'
import { Box, IconButton, Menu, MenuItem, Stack, Typography } from '@mui/material'
import MoreVertIcon from '@mui/icons-material/MoreVert'
import { HelpButton } from '../help/HelpButton'
import { WRAP_ANYWHERE } from './layoutSx'
import { UpLink, type UpLinkTarget } from './UpLink'
import { DETAIL_MENU_BUTTON_SX } from './detailMenuSx'

interface DetailHeaderProps {
  back: UpLinkTarget
  /** Before the title: the record's avatar. */
  leading?: ReactNode
  /** The record's name, rendered as the page's `h1`. */
  title: ReactNode
  subtitle?: ReactNode
  /** Chips about the record, under the title. */
  chips?: ReactNode
  /** The record's state, at the end beside the menu. */
  status?: ReactNode
  /** The one menu holding every action of the record (`DetailMenu`). */
  actions?: ReactNode
}

/**
 * The header of a record's own page (account, investment product, goal; F049): the way up, then
 * the name with what identifies it, and one menu with every action.
 */
export function DetailHeader({
  back,
  leading,
  title,
  subtitle,
  chips,
  status,
  actions,
}: DetailHeaderProps) {
  return (
    <>
      <UpLink {...back} />
      <Stack direction="row" sx={{ alignItems: 'center', gap: 1.75, mb: 3 }}>
        {leading}
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Stack direction="row" sx={{ alignItems: 'center', columnGap: 0.5 }}>
            <Typography variant="h4" component="h1" sx={{ minWidth: 0, ...WRAP_ANYWHERE }}>
              {title}
            </Typography>
            <HelpButton />
          </Stack>
          {subtitle && (
            <Typography sx={{ color: 'text.secondary', ...WRAP_ANYWHERE }}>{subtitle}</Typography>
          )}
          {chips && (
            <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, mt: 0.75 }}>
              {chips}
            </Stack>
          )}
        </Box>
        {status}
        {actions}
      </Stack>
    </>
  )
}

export interface DetailMenuItem {
  label: string
  onClick: () => void
  disabled?: boolean
  /** Removes something: in the error colour. */
  danger?: boolean
}

interface DetailMenuProps {
  /** The button's accessible name. */
  label: string
  items: DetailMenuItem[]
  /** A card's own menu (a holding): a bare button instead of the header's bordered one. */
  plain?: boolean
}

/** The ⋮ button of a `DetailHeader` (or of a card in the page) and its menu. */
export function DetailMenu({ label, items, plain }: DetailMenuProps) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)

  return (
    <>
      <IconButton
        aria-haspopup="menu"
        aria-label={label}
        onClick={(event) => setAnchor(event.currentTarget)}
        size={plain ? 'small' : 'medium'}
        sx={plain ? undefined : DETAIL_MENU_BUTTON_SX}
      >
        <MoreVertIcon fontSize="small" />
      </IconButton>
      <Menu anchorEl={anchor} open={anchor !== null} onClose={() => setAnchor(null)}>
        {items.map((item) => (
          <MenuItem
            key={item.label}
            disabled={item.disabled}
            sx={item.danger ? { color: 'error.main' } : undefined}
            onClick={() => {
              setAnchor(null)
              item.onClick()
            }}
          >
            {item.label}
          </MenuItem>
        ))}
      </Menu>
    </>
  )
}
