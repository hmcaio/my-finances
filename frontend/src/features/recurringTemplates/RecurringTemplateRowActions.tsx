import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { IconButton, Menu, MenuItem } from '@mui/material'
import MoreVertIcon from '@mui/icons-material/MoreVert'
import type { RecurringTemplate } from '../../api/recurringTemplates/recurringTemplates'

interface Props {
  template: RecurringTemplate
  /** A stop or reactivation of this template is in flight. */
  toggling: boolean
  onEdit: (template: RecurringTemplate) => void
  onToggle: (template: RecurringTemplate) => void
}

/** A template's menu: edit its amount and day, and stop or reactivate it. */
export function RecurringTemplateRowActions({ template, toggling, onEdit, onToggle }: Props) {
  const { t } = useTranslation('recurringTemplates')
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)

  function choose(action: (template: RecurringTemplate) => void) {
    setAnchor(null)
    action(template)
  }

  return (
    <>
      <IconButton
        size="small"
        aria-haspopup="menu"
        aria-label={t('rowActions', { name: template.description })}
        onClick={(event) => setAnchor(event.currentTarget)}
      >
        <MoreVertIcon fontSize="small" />
      </IconButton>
      <Menu anchorEl={anchor} open={anchor !== null} onClose={() => setAnchor(null)}>
        <MenuItem onClick={() => choose(onEdit)}>{t('editAmountDayAction')}</MenuItem>
        <MenuItem disabled={toggling} onClick={() => choose(onToggle)}>
          {t(template.active ? 'stopAria' : 'reactivateAria')}
        </MenuItem>
      </Menu>
    </>
  )
}
