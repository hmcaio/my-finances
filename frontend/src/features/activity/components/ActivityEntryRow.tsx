import { useTranslation } from 'react-i18next'
import { Box, Chip, Collapse, IconButton, Stack, Typography } from '@mui/material'
import ExpandLessIcon from '@mui/icons-material/ExpandLess'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import type { AuditAction, AuditLogEntry } from '../../../api/auditLog/auditLog'
import { toneSx } from '../../../components/display/toneSx'
import { VISUALLY_HIDDEN_SX, WRAP_ANYWHERE } from '../../../components/layout/layoutSx'
import { formatDate } from '../../../i18n/format'
import { useLocale } from '../../../providers/locale/useLocale'
import type { Tone } from '../../../theme'
import { formatDiffValue, listedFields } from '../lib/activityDiff'
import { actionLabel, entityTypeLabel, originLabel } from '../lib/activityEnumLabels'
import { fieldLabel } from '../lib/fieldLabels'

/** The action is written on the chip; the tone only helps the eye scan. */
const ACTION_TONES: Record<AuditAction, Tone> = {
  CREATE: 'teal',
  UPDATE: 'blue',
  DELETE: 'rust',
  CLOSE: 'grey',
  REOPEN: 'violet',
  STOPPED: 'grey',
  GENERATED: 'gold',
}

/** An entry's field-by-field changes, each read as "field: old to new". */
function DiffList({ entry }: { entry: AuditLogEntry }) {
  const { t } = useTranslation('activity')
  const { locale } = useLocale()
  const fields = listedFields(entry.changes)
  if (fields.length === 0) {
    return (
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('noFieldChanges')}
      </Typography>
    )
  }
  return (
    <Box
      component="ul"
      aria-label={t('changesForAria', { entityType: entityTypeLabel(entry.entityType, t) })}
      sx={{
        listStyle: 'none',
        m: 0,
        px: 1.75,
        py: 1.25,
        borderRadius: '10px',
        bgcolor: 'background.default',
        typography: 'body2',
        // One set of columns for every row (subgrid below). On a phone the field name takes its own
        // line and only old, arrow and new are columns.
        display: 'grid',
        columnGap: 1.5,
        gridTemplateColumns: {
          xs: 'fit-content(45%) auto minmax(0, 1fr)',
          sm: 'fit-content(30%) fit-content(35%) auto minmax(0, 1fr)',
        },
      }}
    >
      {fields.map((field) => {
        const { from, to } = entry.changes[field]
        const set = (value: unknown) => value !== null && value !== undefined
        const at = { entityType: entry.entityType, field }
        // A list is formatted one record per line.
        const whiteSpace = Array.isArray(from) || Array.isArray(to) ? 'pre-line' : undefined
        return (
          <Box
            component="li"
            key={field}
            sx={{
              display: 'grid',
              gridColumn: '1 / -1',
              gridTemplateColumns: 'subgrid',
              alignItems: 'baseline',
              py: 0.25,
              ...WRAP_ANYWHERE,
            }}
          >
            <Box
              component="span"
              sx={{
                color: 'text.secondary',
                minWidth: 0,
                gridColumn: { xs: '1 / -1', sm: 'auto' },
              }}
            >
              {fieldLabel(entry.entityType, field, t)}
            </Box>
            <Box
              component={set(from) ? 'del' : 'span'}
              data-column="from"
              sx={{ minWidth: 0, whiteSpace, color: set(from) ? 'error.main' : 'text.secondary' }}
            >
              {formatDiffValue(from, locale, t, at)}
            </Box>
            <Box
              component="span"
              data-column="arrow"
              aria-hidden="true"
              sx={{ color: 'text.secondary' }}
            >
              →
            </Box>
            <Box component="span" sx={VISUALLY_HIDDEN_SX}>
              {t('diffTo')}
            </Box>
            <Box
              component={set(to) ? 'ins' : 'span'}
              data-column="to"
              sx={{
                minWidth: 0,
                whiteSpace,
                textDecoration: 'none',
                fontWeight: 600,
                color: set(to) ? 'primary.main' : 'text.secondary',
              }}
            >
              {formatDiffValue(to, locale, t, at)}
            </Box>
          </Box>
        )
      })}
    </Box>
  )
}

interface ActivityEntryRowProps {
  entry: AuditLogEntry
  expanded: boolean
  onToggle: () => void
}

/**
 * One activity entry in its day's card (F046): time, action, entity type, label and origin, with a
 * toggle (the button, or the whole line) that reveals its field-by-field changes.
 */
export function ActivityEntryRow({ entry, expanded, onToggle }: ActivityEntryRowProps) {
  const { t } = useTranslation('activity')
  const { locale } = useLocale()
  const time = formatDate(new Date(entry.occurredAt), locale, {
    hour: '2-digit',
    minute: '2-digit',
  })

  return (
    <Box
      component="li"
      sx={{ borderTop: 1, borderColor: 'divider', '&:first-of-type': { borderTop: 0 } }}
    >
      <Stack
        direction="row"
        onClick={onToggle}
        sx={{ alignItems: 'center', gap: 1, px: { xs: 1.5, sm: 2.5 }, py: 0.75, cursor: 'pointer' }}
      >
        <Stack
          direction="row"
          sx={{ flexGrow: 1, minWidth: 0, flexWrap: 'wrap', alignItems: 'center', gap: 1 }}
        >
          <Typography variant="body2" sx={{ color: 'text.secondary', minWidth: 64 }}>
            {time}
          </Typography>
          <Chip
            size="small"
            label={actionLabel(entry.action, t)}
            sx={toneSx(ACTION_TONES[entry.action])}
          />
          <Typography variant="body2" component="span" sx={{ minWidth: 0, ...WRAP_ANYWHERE }}>
            <Box component="span" sx={{ color: 'text.secondary' }}>
              {entityTypeLabel(entry.entityType, t)}
            </Box>
            {entry.entityLabel && (
              <>
                {' · '}
                <Box component="strong">{entry.entityLabel}</Box>
              </>
            )}
          </Typography>
          <Chip
            size="small"
            label={originLabel(entry.origin, t)}
            sx={[toneSx('grey'), { ml: 'auto' }]}
          />
        </Stack>
        <IconButton
          size="small"
          aria-label={expanded ? t('collapseDetails') : t('expandDetails')}
          aria-expanded={expanded}
          // The line toggles on click too; without this the two toggles cancel each other out.
          onClick={(e) => {
            e.stopPropagation()
            onToggle()
          }}
          sx={{ minWidth: 44, minHeight: 44, flexShrink: 0 }}
        >
          {expanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
        </IconButton>
      </Stack>
      <Collapse in={expanded} unmountOnExit>
        <Box sx={{ px: { xs: 1.5, sm: 2.5 }, pb: 1.5 }}>
          <DiffList entry={entry} />
        </Box>
      </Collapse>
    </Box>
  )
}
