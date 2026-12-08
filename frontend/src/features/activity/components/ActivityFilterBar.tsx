import { useTranslation } from 'react-i18next'
import { MenuItem, Select } from '@mui/material'
import type {
  AuditAction,
  AuditEntityType,
  AuditLogFilter,
  AuditOrigin,
} from '../../../api/auditLog/auditLog'
import { ResponsiveFilterBar } from '../../../components/layout/ResponsiveFilterBar'
import { actionLabel, entityTypeLabel, originLabel } from '../lib/activityEnumLabels'
import {
  ACTIONS,
  ENTITY_TYPES,
  ORIGINS,
  endOfDayIso,
  localDateOf,
  startOfDayIso,
} from '../lib/activityFilters'
import { SELECT_MIN_WIDTH } from '../../../components/layout/layoutSx'

/** The selects as pills, like the other filter rows of the redesign. */
const PILL_SX = { borderRadius: 999, bgcolor: 'background.paper' } as const
import { DateField } from '../../../components/inputs/DateField'

interface ActivityFilterBarProps {
  filters: AuditLogFilter
  /** Merges `patch` into the filters (the page also resets to the first page). */
  onChange: (patch: Partial<AuditLogFilter>) => void
  onClear: () => void
}

/** The Activity page's date range / entity type / action / origin filters. */
export function ActivityFilterBar({ filters, onChange, onClear }: ActivityFilterBarProps) {
  const { t } = useTranslation('activity')
  const activeFilterCount = Object.values(filters).filter(Boolean).length
  return (
    <ResponsiveFilterBar activeCount={activeFilterCount} onClear={onClear}>
      <DateField
        label={t('filters.from')}
        size="small"
        clearable
        value={filters.from ? localDateOf(filters.from) : ''}
        onChange={(date) => onChange({ from: date ? startOfDayIso(date) : undefined })}
      />
      <DateField
        label={t('filters.to')}
        size="small"
        clearable
        value={filters.to ? localDateOf(filters.to) : ''}
        onChange={(date) => onChange({ to: date ? endOfDayIso(date) : undefined })}
      />
      <Select
        size="small"
        displayEmpty
        value={filters.entityType ?? ''}
        onChange={(e) => onChange({ entityType: (e.target.value || undefined) as AuditEntityType })}
        aria-label={t('filters.entityTypeAria')}
        sx={{ ...SELECT_MIN_WIDTH, ...PILL_SX }}
      >
        <MenuItem value="">{t('filters.allEntityTypes')}</MenuItem>
        {ENTITY_TYPES.map((entityType) => (
          <MenuItem key={entityType} value={entityType}>
            {entityTypeLabel(entityType, t)}
          </MenuItem>
        ))}
      </Select>
      <Select
        size="small"
        displayEmpty
        value={filters.action ?? ''}
        onChange={(e) => onChange({ action: (e.target.value || undefined) as AuditAction })}
        aria-label={t('filters.actionAria')}
        sx={{ ...SELECT_MIN_WIDTH, ...PILL_SX }}
      >
        <MenuItem value="">{t('filters.allActions')}</MenuItem>
        {ACTIONS.map((action) => (
          <MenuItem key={action} value={action}>
            {actionLabel(action, t)}
          </MenuItem>
        ))}
      </Select>
      <Select
        size="small"
        displayEmpty
        value={filters.origin ?? ''}
        onChange={(e) => onChange({ origin: (e.target.value || undefined) as AuditOrigin })}
        aria-label={t('filters.originAria')}
        sx={{ ...SELECT_MIN_WIDTH, ...PILL_SX }}
      >
        <MenuItem value="">{t('filters.allOrigins')}</MenuItem>
        {ORIGINS.map((origin) => (
          <MenuItem key={origin} value={origin}>
            {originLabel(origin, t)}
          </MenuItem>
        ))}
      </Select>
    </ResponsiveFilterBar>
  )
}
