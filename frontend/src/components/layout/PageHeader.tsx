import { useId, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { IconButton, Popover, Stack, Typography, type SxProps, type Theme } from '@mui/material'
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined'

interface PageHeaderProps {
  /** The page title, rendered as the page's `h1` (in the `h4` style). Already translated. */
  title: ReactNode
  /** For a list embedded in another page (F044): `h2` makes the title a section heading, `none`
   * drops it (a tab already names the list). The (i) button and the actions stay. */
  heading?: 'h1' | 'h2' | 'none'
  /** What the page is for, shown by an (i) button beside the title. Already translated. */
  info?: ReactNode
  /** The page-level actions (an "Add" button, its menu), at the end of the row. */
  children?: ReactNode
  /** Per-site additions, merged after the base row. */
  sx?: SxProps<Theme>
}

/** The title row of a page: the `h1` (and its (i) button) at the start, its actions at the end
 * (wrapping under the title when they do not fit, so a phone never squeezes it), 24px above the
 * content. A page with neither info nor actions keeps a plain `Typography`. */
export function PageHeader({ title, heading = 'h1', info, children, sx }: PageHeaderProps) {
  const titleElement = heading !== 'none' && (
    <Typography variant={heading === 'h1' ? 'h4' : 'h6'} component={heading}>
      {title}
    </Typography>
  )
  return (
    <Stack
      direction="row"
      sx={[
        {
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 2,
          mb: heading === 'h1' ? 3 : 2,
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {info === undefined ? (
        titleElement
      ) : (
        <Stack direction="row" sx={{ alignItems: 'center', gap: 0.5, minWidth: 0 }}>
          {titleElement}
          <PageInfo>{info}</PageInfo>
        </Stack>
      )}
      {children}
    </Stack>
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
