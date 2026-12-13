import { useTranslation } from 'react-i18next'
import { IconButton, Menu, MenuItem } from '@mui/material'
import MoreVertIcon from '@mui/icons-material/MoreVert'
import type { LedgerEntry } from '../../../api/ledger/ledger'

/** The row whose menu is open, and the button it hangs from. */
export interface EntryMenuTarget {
  anchor: HTMLElement
  entry: LedgerEntry
}

interface EntryMenuButtonProps {
  entry: LedgerEntry
  onOpen: (anchor: HTMLElement, entry: LedgerEntry) => void
}

/** A ledger row's "more actions" button. */
export function EntryMenuButton({ entry, onOpen }: EntryMenuButtonProps) {
  const { t } = useTranslation('ledger')
  return (
    <IconButton
      size="small"
      edge="end"
      aria-haspopup="menu"
      aria-label={t('row.actions', { description: entry.description })}
      onClick={(event) => onOpen(event.currentTarget, entry)}
    >
      <MoreVertIcon fontSize="small" />
    </IconButton>
  )
}

interface EntryMenuProps {
  target: EntryMenuTarget | null
  onClose: () => void
  onEdit?: (entry: LedgerEntry) => void
  onDelete?: (entry: LedgerEntry) => void
}

/** Edit and Delete of a ledger row, one menu per list. */
export function EntryMenu({ target, onClose, onEdit, onDelete }: EntryMenuProps) {
  const { t } = useTranslation('common')

  function choose(action: (entry: LedgerEntry) => void) {
    if (target) action(target.entry)
    onClose()
  }

  return (
    <Menu anchorEl={target?.anchor} open={target !== null} onClose={onClose}>
      {onEdit && <MenuItem onClick={() => choose(onEdit)}>{t('actions.edit')}</MenuItem>}
      {onDelete && <MenuItem onClick={() => choose(onDelete)}>{t('actions.delete')}</MenuItem>}
    </Menu>
  )
}
