import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { IconButton, Menu, MenuItem } from '@mui/material'
import MoreVertIcon from '@mui/icons-material/MoreVert'
import type { Account } from '../../../api/accounts/accounts'

interface Props {
  account: Account
  onEdit: (account: Account) => void
  onClose: (account: Account) => void
  onDelete: (account: Account) => void
}

/** An account's menu: Edit, Close (once) and Delete. Close and Delete ask for confirmation. */
export function AccountRowActions({ account, onEdit, onClose, onDelete }: Props) {
  const { t } = useTranslation(['accounts', 'common'])
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)

  function choose(action: (account: Account) => void) {
    setAnchor(null)
    action(account)
  }

  return (
    <>
      <IconButton
        size="small"
        aria-haspopup="menu"
        aria-label={t('accounts:cardActions', { name: account.name })}
        onClick={(event) => setAnchor(event.currentTarget)}
      >
        <MoreVertIcon fontSize="small" />
      </IconButton>
      <Menu anchorEl={anchor} open={anchor !== null} onClose={() => setAnchor(null)}>
        <MenuItem onClick={() => choose(onEdit)}>{t('accounts:editAction')}</MenuItem>
        <MenuItem disabled={account.closed} onClick={() => choose(onClose)}>
          {t('accounts:closeAction')}
        </MenuItem>
        <MenuItem onClick={() => choose(onDelete)}>{t('common:actions.delete')}</MenuItem>
      </Menu>
    </>
  )
}
