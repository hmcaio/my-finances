import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, ButtonBase, Chip, Collapse, Paper, Stack, Typography } from '@mui/material'
import ExpandLessIcon from '@mui/icons-material/ExpandLess'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import type {
  LedgerEntry,
  LedgerPendingOccurrence,
  LedgerRecurring,
} from '../../../api/ledger/ledger'
import { CARD_TITLE_SX } from '../../../components/display/cardSx'
import { InitialsAvatar } from '../../../components/display/InitialsAvatar'
import { WRAP_ANYWHERE } from '../../../components/layout/layoutSx'
import { formatAxisDate, formatSignedMoney } from '../../../i18n/format'
import { useLocale } from '../../../providers/locale/useLocale'
import type { Tone } from '../../../theme'
import { initials } from '../../../utils/initials'
import { ConfirmOccurrenceDialog } from '../../recurringTemplates/components/ConfirmOccurrenceDialog'
import { DismissOccurrenceDialog } from '../../recurringTemplates/components/DismissOccurrenceDialog'
import { PendingOccurrenceActions } from '../../recurringTemplates/components/PendingOccurrenceActions'
import type { LedgerLookups } from '../hooks/useLedgerLookups'
import { formatEntryAmount, ledgerEntryStyle } from '../lib/ledgerEntryStyle'
import { recurringRows, type RecurringRow, type RecurringStatus } from '../lib/recurringRows'
import { EntryMenu, EntryMenuButton, type EntryMenuTarget } from './EntryMenu'

const STATUS_TONES: Record<RecurringStatus, Tone> = {
  confirmed: 'teal',
  pending: 'gold',
  upcoming: 'grey',
}

/** As wide as a row's menu button, kept on rows without one so the amounts stay in a column. */
const MENU_SLOT_WIDTH = 30

interface RecurringSectionProps {
  recurring: LedgerRecurring | null | undefined
  lookups: LedgerLookups
  onEdit: (entry: LedgerEntry) => void
  onDelete: (entry: LedgerEntry) => void
}

/**
 * The month's recurring templates on the Ledger (F043, PRD S6.16): what was confirmed, what waits
 * to be and what is not due yet, in calendar order, in a card that collapses. Nothing when the
 * month has no such row. Confirmed rows are transactions and get the list's actions; pending rows
 * get the Dashboard's Confirm and Dismiss.
 */
export function RecurringSection({ recurring, lookups, onEdit, onDelete }: RecurringSectionProps) {
  const { t } = useTranslation('ledger')
  const { locale } = useLocale()
  const headingId = useId()
  const bodyId = useId()
  const [open, setOpen] = useState(true)
  const [menu, setMenu] = useState<EntryMenuTarget | null>(null)
  const [confirmTarget, setConfirmTarget] = useState<LedgerPendingOccurrence | null>(null)
  const [dismissTarget, setDismissTarget] = useState<LedgerPendingOccurrence | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Mounted from the first pending row on: they outlive the last one, to close with their
  // animation, and a month with nothing pending fetches nothing for them.
  const [hasDialogs, setHasDialogs] = useState(false)
  if (!hasDialogs && (recurring?.pending.length ?? 0) > 0) setHasDialogs(true)

  const rows = recurring ? recurringRows(recurring, lookups.categoryType, locale) : []

  return (
    <>
      {recurring && rows.length > 0 && (
        <Paper
          component="section"
          variant="outlined"
          aria-labelledby={headingId}
          sx={{ px: { xs: 1.5, sm: 2.5 }, py: 1.5, mb: 2.5 }}
        >
          <Typography component="h2" sx={CARD_TITLE_SX}>
            <ButtonBase
              aria-expanded={open}
              aria-controls={bodyId}
              onClick={() => setOpen((shown) => !shown)}
              sx={{
                gap: 0.5,
                py: 0.5,
                pr: 1,
                borderRadius: 1,
                font: 'inherit',
                '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main' },
              }}
            >
              {open ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
              <span id={headingId}>{t('recurringSection.title')}</span>
            </ButtonBase>
          </Typography>
          <Stack
            direction="row"
            sx={{ flexWrap: 'wrap', columnGap: 2, mb: 0.5, color: 'text.secondary' }}
          >
            <Typography variant="caption">
              {t('recurringSection.confirmed', {
                confirmed: recurring.confirmed.length,
                total: rows.length,
                amount: formatSignedMoney(recurring.totals.confirmed, locale),
              })}
            </Typography>
            <Typography variant="caption">
              {t('recurringSection.toGo', {
                amount: formatSignedMoney(recurring.totals.toGo, locale),
              })}
            </Typography>
          </Stack>
          <Collapse in={open} id={bodyId}>
            <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
              {rows.map((row) => (
                <Row
                  key={row.key}
                  row={row}
                  lookups={lookups}
                  onMenu={(anchor, entry) => setMenu({ anchor, entry })}
                  onConfirm={setConfirmTarget}
                  onDismiss={(occurrence) => {
                    setError(null)
                    setDismissTarget(occurrence)
                  }}
                />
              ))}
            </Box>
          </Collapse>
        </Paper>
      )}

      <EntryMenu target={menu} onClose={() => setMenu(null)} onEdit={onEdit} onDelete={onDelete} />
      {hasDialogs && (
        <>
          <ConfirmOccurrenceDialog
            occurrence={
              confirmTarget && {
                id: confirmTarget.occurrenceId,
                amount: confirmTarget.amount,
                dueDate: confirmTarget.dueDate,
              }
            }
            defaultAccountId={confirmTarget?.accountId ?? ''}
            onClose={() => setConfirmTarget(null)}
          />
          <DismissOccurrenceDialog
            occurrence={dismissTarget && { id: dismissTarget.occurrenceId }}
            onClose={() => {
              setDismissTarget(null)
              setError(null)
            }}
            onError={setError}
            error={error}
            onDismissError={() => setError(null)}
          />
        </>
      )}
    </>
  )
}

interface RowProps {
  row: RecurringRow
  lookups: LedgerLookups
  onMenu: (anchor: HTMLElement, entry: LedgerEntry) => void
  onConfirm: (occurrence: LedgerPendingOccurrence) => void
  onDismiss: (occurrence: LedgerPendingOccurrence) => void
}

function Row({ row, lookups, onMenu, onConfirm, onDismiss }: RowProps) {
  const { t } = useTranslation('ledger')
  const { locale } = useLocale()
  const { tone, color, labelKey } = ledgerEntryStyle(row.type)
  const category = lookups.categoryName(row.categoryId)
  const pending = row.status === 'pending' ? row.occurrence : null

  return (
    <Stack
      component="li"
      direction="row"
      sx={{
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 1.5,
        py: 1.5,
        borderTop: 1,
        borderColor: 'divider',
        '&:first-of-type': { borderTop: 0 },
      }}
    >
      <InitialsAvatar text={initials(category)} tone={tone} aria-label={t(labelKey)} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography component="div" sx={{ fontWeight: 600, ...WRAP_ANYWHERE }}>
          {row.description}
        </Typography>
        <Typography
          variant="caption"
          component="div"
          sx={{ color: 'text.secondary', ...WRAP_ANYWHERE }}
        >
          {[
            formatAxisDate(row.date, locale, 'monthDay'),
            category,
            lookups.accountName(row.accountId),
          ].join(' · ')}
        </Typography>
        <Chip
          size="small"
          label={t(`recurringSection.status.${row.status}`)}
          sx={(theme) => ({
            mt: 0.5,
            height: 20,
            fontSize: 11,
            fontWeight: 600,
            // Optional: a component rendered outside the app's ThemeProvider (tests) has no tones.
            bgcolor: theme.palette.tones?.[STATUS_TONES[row.status]].background,
            color: theme.palette.tones?.[STATUS_TONES[row.status]].text,
          })}
        />
      </Box>
      {/* Ordered after a pending row's buttons from `sm` up, so the amounts stay in a column. */}
      <Typography
        component="div"
        sx={{ order: { sm: 1 }, color, fontWeight: 600, whiteSpace: 'nowrap' }}
      >
        {formatEntryAmount(row.type, row.amount, locale)}
      </Typography>
      <Box sx={{ order: { sm: 1 }, width: MENU_SLOT_WIDTH, flexShrink: 0 }}>
        {row.status === 'confirmed' && <EntryMenuButton entry={row.entry} onOpen={onMenu} />}
      </Box>
      {pending && (
        <PendingOccurrenceActions
          onConfirm={() => onConfirm(pending)}
          onDismiss={() => onDismiss(pending)}
          sx={{ flexBasis: { xs: '100%', sm: 'auto' } }}
        />
      )}
    </Stack>
  )
}
