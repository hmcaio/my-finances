import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Box,
  Chip,
  IconButton,
  Menu,
  MenuItem,
  Paper,
  Skeleton,
  Stack,
  Typography,
} from '@mui/material'
import MoreVertIcon from '@mui/icons-material/MoreVert'
import type { LedgerDayTotal, LedgerEntry } from '../../../api/ledger/ledger'
import { InitialsAvatar } from '../../../components/display/InitialsAvatar'
import { fadeInSx } from '../../../components/feedback/fadeIn'
import { LoadFailedNotice } from '../../../components/feedback/LoadFailedNotice'
import { VISUALLY_HIDDEN_SX, WRAP_ANYWHERE } from '../../../components/layout/layoutSx'
import type { LoadState } from '../../../hooks/queryState'
import { useDelayedFlag } from '../../../hooks/useDelayedFlag'
import { formatQuantity, formatSignedMoney } from '../../../i18n/format'
import { useLocale } from '../../../providers/locale/useLocale'
import { initials } from '../../../utils/initials'
import { today } from '../../../utils/localDate'
import type { LedgerLookups } from '../hooks/useLedgerLookups'
import { dayLabel, groupByDay, type DayGroup } from '../lib/dayGroups'
import { formatEntryAmount, ledgerEntryStyle } from '../lib/ledgerEntryStyle'

/** Buy/Sell chips shown on a trade confirmation before collapsing into "+N more" (F027). */
const MAX_TRADE_CHIPS = 3

const SKELETON_ROWS = 5

interface LedgerTableProps {
  entries: LedgerEntry[] | undefined
  /** The days' totals from the API; a day missing here (only transfers) shows none. */
  dayTotals: LedgerDayTotal[] | undefined
  /** Skeleton / failure + Retry (usually `combineLoadState`). */
  state: LoadState
  onRetry?: () => void
  lookups: LedgerLookups
  /** Row actions. Omit both for a read-only list (the account page's embed). */
  onEdit?: (entry: LedgerEntry) => void
  onDelete?: (entry: LedgerEntry) => void
  /** The day headers' level, one under the heading the list sits below. */
  headingLevel?: 'h2' | 'h3'
  emptyMessage?: string
  'aria-label'?: string
}

const rowKey = (entry: LedgerEntry) =>
  `${entry.type === 'TRANSFER' ? 'transfer' : 'tx'}-${entry.id}`

/**
 * The Ledger's list (F037, F045): transactions and transfers grouped by day, one card per day
 * under a header with the day's net, the same rows at every width (ADR 0039). Shared by the
 * Ledger page and the account page's read-only embed. A transfer shows `From → To` and an
 * unsigned neutral amount. A row's menu calls `onEdit`/`onDelete`; without them there is none.
 */
export function LedgerTable({
  entries,
  dayTotals,
  state,
  onRetry,
  lookups,
  onEdit,
  onDelete,
  headingLevel = 'h2',
  emptyMessage,
  'aria-label': ariaLabel,
}: LedgerTableProps) {
  const { t } = useTranslation(['ledger', 'transfers', 'common'])
  const showSkeleton = useDelayedFlag(state.loading)
  const [menu, setMenu] = useState<{ anchor: HTMLElement; entry: LedgerEntry } | null>(null)

  const label = ariaLabel ?? t('ledger:aria')
  const hasActions = onEdit !== undefined || onDelete !== undefined

  function choose(action: (entry: LedgerEntry) => void) {
    if (menu) action(menu.entry)
    setMenu(null)
  }

  let content
  if (state.loading) {
    content = showSkeleton && (
      <Paper variant="outlined" sx={{ px: 2.5, py: 1.5 }}>
        <Box component="span" sx={VISUALLY_HIDDEN_SX}>
          {t('common:loading')}
        </Box>
        {Array.from({ length: SKELETON_ROWS }, (_, row) => (
          <Skeleton key={row} variant="text" height={48} />
        ))}
      </Paper>
    )
  } else if (state.loadError) {
    content = (
      <Paper variant="outlined" sx={{ p: 2.5 }}>
        <LoadFailedNotice message={state.loadError} onRetry={onRetry ?? state.reload} />
      </Paper>
    )
  } else if (entries?.length === 0) {
    content = (
      <Paper variant="outlined" sx={{ p: 2.5 }}>
        <Typography align="center" sx={{ color: 'text.secondary' }}>
          {emptyMessage ?? t('ledger:empty.noEntries')}
        </Typography>
      </Paper>
    )
  } else {
    content = groupByDay(entries ?? []).map((group) => (
      <Day
        key={group.date}
        group={group}
        total={dayTotals?.find((total) => total.date === group.date)}
        headingLevel={headingLevel}
        lookups={lookups}
        onMenu={hasActions ? (anchor, entry) => setMenu({ anchor, entry }) : undefined}
      />
    ))
  }

  return (
    <Stack
      role="group"
      aria-label={label}
      aria-busy={state.loading}
      sx={[{ gap: 2.5 }, !state.loading && fadeInSx]}
    >
      {content}
      <Menu anchorEl={menu?.anchor} open={menu !== null} onClose={() => setMenu(null)}>
        {onEdit && <MenuItem onClick={() => choose(onEdit)}>{t('common:actions.edit')}</MenuItem>}
        {onDelete && (
          <MenuItem onClick={() => choose(onDelete)}>{t('common:actions.delete')}</MenuItem>
        )}
      </Menu>
    </Stack>
  )
}

interface DayProps {
  group: DayGroup
  total: LedgerDayTotal | undefined
  headingLevel: 'h2' | 'h3'
  lookups: LedgerLookups
  onMenu?: (anchor: HTMLElement, entry: LedgerEntry) => void
}

function Day({ group, total, headingLevel, lookups, onMenu }: DayProps) {
  const { t } = useTranslation('ledger')
  const { locale } = useLocale()
  const headingId = useId()
  const now = today()
  const date = dayLabel(group.date, now, locale)

  return (
    <Box component="section" aria-labelledby={headingId}>
      <Stack
        direction="row"
        sx={{
          justifyContent: 'space-between',
          alignItems: 'baseline',
          flexWrap: 'wrap',
          columnGap: 2,
          px: 0.5,
          mb: 1.25,
        }}
      >
        <Typography
          id={headingId}
          component={headingLevel}
          sx={{
            fontSize: 12,
            fontWeight: 600,
            letterSpacing: '0.04em',
            textTransform: 'uppercase',
            color: 'text.secondary',
          }}
        >
          {group.date === now ? t('day.today', { date }) : date}
        </Typography>
        {total && (
          <Typography
            component="div"
            sx={{
              fontSize: 13,
              fontWeight: 600,
              whiteSpace: 'nowrap',
              color:
                total.net > 0 ? 'primary.main' : total.net < 0 ? 'error.main' : 'text.secondary',
            }}
          >
            <Box component="span" sx={VISUALLY_HIDDEN_SX}>
              {t('day.total')}{' '}
            </Box>
            <span data-day-net>{formatSignedMoney(total.net, locale)}</span>
          </Typography>
        )}
      </Stack>
      <Paper variant="outlined" sx={{ px: { xs: 1.5, sm: 2.5 }, py: 0.5 }}>
        <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
          {group.entries.map((entry) => (
            <EntryRow key={rowKey(entry)} entry={entry} lookups={lookups} onMenu={onMenu} />
          ))}
        </Box>
      </Paper>
    </Box>
  )
}

interface EntryRowProps {
  entry: LedgerEntry
  lookups: LedgerLookups
  onMenu?: (anchor: HTMLElement, entry: LedgerEntry) => void
}

function EntryRow({ entry, lookups, onMenu }: EntryRowProps) {
  const { t } = useTranslation(['ledger', 'transfers'])
  const { locale } = useLocale()
  const { tone, color, labelKey } = ledgerEntryStyle(entry.type)
  const isTransfer = entry.type === 'TRANSFER'
  const category = isTransfer ? '' : lookups.categoryName(entry.categoryId ?? '')

  const details = isTransfer
    ? [
        `${lookups.accountName(entry.fromAccountId ?? '')} → ${lookups.accountName(entry.toAccountId ?? '')}`,
      ]
    : [category, lookups.accountName(entry.accountId ?? '')]
  if (entry.liters !== null) {
    details.push(t('ledger:row.liters', { liters: formatQuantity(entry.liters, locale) }))
  }

  /** A "Buy X"/"Sell Y" label per distinct line of a trade confirmation, collapsed past a few. */
  const labels = [
    ...new Set(
      entry.tradeLines.map((line) =>
        t(line.side === 'BUY' ? 'transfers:tradeLabelBuy' : 'transfers:tradeLabelSell', {
          product: lookups.productName(line.productId),
        }),
      ),
    ),
  ]
  const chips =
    labels.length <= MAX_TRADE_CHIPS
      ? labels
      : [
          ...labels.slice(0, MAX_TRADE_CHIPS),
          t('transfers:moreChips', { count: labels.length - MAX_TRADE_CHIPS }),
        ]

  return (
    <Stack
      component="li"
      direction="row"
      sx={{
        alignItems: 'center',
        gap: 1.5,
        py: 1.5,
        minWidth: 0,
        borderTop: 1,
        borderColor: 'divider',
        '&:first-of-type': { borderTop: 0 },
      }}
    >
      <InitialsAvatar
        text={isTransfer ? '⇄' : initials(category)}
        tone={tone}
        aria-label={t(`ledger:${labelKey}`)}
      />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography component="div" sx={{ fontWeight: 600, ...WRAP_ANYWHERE }}>
          {entry.description}
        </Typography>
        <Typography
          variant="caption"
          component="div"
          sx={{ color: 'text.secondary', ...WRAP_ANYWHERE }}
        >
          {details.join(' · ')}
        </Typography>
        {chips.length > 0 && (
          <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.5, mt: 0.5 }}>
            {chips.map((chip, i) => (
              <Chip key={i} label={chip} size="small" />
            ))}
          </Stack>
        )}
      </Box>
      <Chip
        size="small"
        label={
          isTransfer
            ? t('ledger:type.transfer')
            : lookups.paymentMethodName(entry.paymentMethodId ?? '')
        }
        sx={{
          display: { xs: 'none', sm: 'inline-flex' },
          maxWidth: 180,
          bgcolor: 'raised',
          color: 'text.secondary',
          fontWeight: 600,
        }}
      />
      <Typography
        component="div"
        sx={{ color, fontWeight: 600, whiteSpace: 'nowrap', textAlign: 'right' }}
      >
        {formatEntryAmount(entry.type, entry.amount, locale)}
      </Typography>
      {onMenu && (
        <IconButton
          size="small"
          edge="end"
          aria-haspopup="menu"
          aria-label={t('ledger:row.actions', { description: entry.description })}
          onClick={(event) => onMenu(event.currentTarget, entry)}
        >
          <MoreVertIcon fontSize="small" />
        </IconButton>
      )}
    </Stack>
  )
}
