import { useContext, useId, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { IconButton, Popover, Stack, Typography, type SxProps, type Theme } from '@mui/material'
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined'
import { useHelp } from '../../providers/help/useHelp'
import { HelpButton } from '../help/HelpButton'
import { TopBarSlotContext } from './topBarSlot'
import { WRAP_ANYWHERE } from './layoutSx'
import { UpLink, type UpLinkTarget } from './UpLink'

interface PageHeaderProps {
  /** The page title, rendered as the page's `h1` (in the `h4` style). Already translated. */
  title: ReactNode
  /** `h2` for a list that is one section of another page (F044): the (i) and the actions stay. */
  heading?: 'h1' | 'h2'
  /** What the page is for, shown by an (i) button beside the title. Already translated. */
  info?: ReactNode
  /** A sub-page's way up: one link above the title to its menu parent (issue #391). Every page one
   * level below a menu item passes it. */
  back?: UpLinkTarget
  /** Chips about the record (open/closed, status) beside the title, outside the `h1`. */
  status?: ReactNode
  /** The page-level actions (an "Add" button, its menu), at the end of the row. */
  children?: ReactNode
  /** Per-site additions, merged after the base row. */
  sx?: SxProps<Theme>
}

/** The title row of a page: the `h1` (with its `status` chips, (i) and help buttons) at the start,
 * its actions at the end (wrapping under the title when they do not fit, so a phone never squeezes
 * it), 24px above the content, with a sub-page's up link above it. Where the phone's top bar names
 * the page, the buttons move up there and the actions keep the end of the row; `status` is for
 * sub-pages, which the bar does not title. */
export function PageHeader({
  title,
  heading = 'h1',
  info,
  back,
  status,
  children,
  sx,
}: PageHeaderProps) {
  const slot = useContext(TopBarSlotContext)
  // The slot stands in for an `h1` only: a section's own heading stays in view.
  const topBar = heading === 'h1' ? slot : null
  const titleElement = (
    <Typography variant={heading === 'h1' ? 'h4' : 'h6'} component={heading} sx={WRAP_ANYWHERE}>
      {title}
    </Typography>
  )
  const help = info === undefined ? null : <PageInfo>{info}</PageInfo>
  const hasHelpButton = useHelp() !== null && heading === 'h1'
  const grouped = !topBar && (help !== null || hasHelpButton || status !== undefined)
  return (
    <>
      {back && <UpLink {...back} />}
      <Stack
        direction="row"
        sx={[
          {
            flexWrap: 'wrap',
            alignItems: 'center',
            // The title is out of sight and out of flow there.
            justifyContent: topBar ? 'flex-end' : 'space-between',
            gap: 2,
            mb: topBar && !children ? 0 : heading === 'h1' ? 3 : 2,
          },
          ...(Array.isArray(sx) ? sx : [sx]),
        ]}
      >
        {!grouped ? (
          titleElement
        ) : (
          <Stack
            direction="row"
            sx={{
              alignItems: 'center',
              flexWrap: 'wrap',
              columnGap: status ? 1.5 : 0.5,
              rowGap: 0.5,
              minWidth: 0,
            }}
          >
            {titleElement}
            {status}
            {help}
            {hasHelpButton && <HelpButton />}
          </Stack>
        )}
        {topBar && help && createPortal(help, topBar)}
        {/* Portals itself into the top bar. */}
        {topBar && hasHelpButton && <HelpButton />}
        {children}
      </Stack>
    </>
  )
}

/** The (i) button and its popover: opened by a click, not hover, so it works on touch. */
function PageInfo({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const id = useId()
  const textId = `${id}-text`
  const open = anchor !== null
  const label = t('pageInfo.label')

  return (
    <>
      <IconButton
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={(event) => setAnchor(event.currentTarget)}
      >
        <InfoOutlinedIcon fontSize="small" />
      </IconButton>
      <Popover
        open={open}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        slotProps={{
          paper: {
            id,
            role: 'dialog',
            'aria-label': label,
            'aria-describedby': textId,
            sx: { p: 2, maxWidth: 'min(360px, calc(100% - 32px))' },
          },
        }}
      >
        <Typography id={textId} variant="body2">
          {children}
        </Typography>
      </Popover>
    </>
  )
}
