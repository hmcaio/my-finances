import { useContext } from 'react'
import { createPortal } from 'react-dom'
import { IconButton } from '@mui/material'
import HelpOutlineIcon from '@mui/icons-material/HelpOutlineOutlined'
import { useTranslation } from 'react-i18next'
import { useHelp } from '../../providers/help/useHelp'
import { TopBarSlotContext } from '../layout/topBarSlot'

/**
 * The "?" beside a page's name that opens its help article (F047). Where the phone's top bar names
 * the page, it moves to the end of that bar. Render it beside an `h1` only; outside the shell it
 * renders nothing.
 */
export function HelpButton() {
  const { t } = useTranslation('help')
  const help = useHelp()
  const slot = useContext(TopBarSlotContext)
  if (!help) return null

  const button = (
    <IconButton
      aria-label={t('button')}
      aria-expanded={help.open}
      onClick={(event) => (help.open ? help.close() : help.openHelp(event.currentTarget))}
    >
      <HelpOutlineIcon fontSize="small" />
    </IconButton>
  )
  return slot ? createPortal(button, slot) : button
}
