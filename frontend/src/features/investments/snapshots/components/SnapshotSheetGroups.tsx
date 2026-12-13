import { useRef, type KeyboardEvent, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, Paper, Stack, TextField, Typography } from '@mui/material'
import type { SnapshotSheetRow } from '../../../../api/investments/products/investmentSnapshotSheet'
import { SnapshotChip } from '../../../../components/display/SnapshotChip'
import { OVERLINE_SX } from '../../../../components/display/figureSx'
import { WRAP_ANYWHERE } from '../../../../components/layout/layoutSx'
import { formatMoney } from '../../../../i18n/format'
import { useLocale } from '../../../../providers/locale/useLocale'
import type { SheetGroup } from '../lib/sheetGroups'
import { checkBalance, differenceOf, type SheetInputs } from '../lib/snapshotSheet'

/** Room the sticky bar takes at the bottom: a focused input scrolls clear of it. */
const CLEAR_OF_BAR = 112

interface SnapshotSheetGroupsProps {
  groups: SheetGroup[]
  inputs: SheetInputs
  onInputChange: (holdingId: string, value: string) => void
  /** Why a row is flagged (its own bad input, or what the server said), if it is. */
  rowError: (holdingId: string) => string | undefined
  /** Where Enter in the last row's balance goes. */
  saveButtonRef: RefObject<HTMLButtonElement | null>
}

/**
 * The sheet's holdings (F040, F049), one card per account: each row is the product, its previous
 * balance and how old it is, the balance input and the live difference. The input has an
 * `aria-label` naming its product and account (many identical "Balance" fields would otherwise be
 * indistinguishable). Enter in a balance moves to the next one shown and, from the last, to Save.
 */
export function SnapshotSheetGroups({
  groups,
  inputs,
  onInputChange,
  rowError,
  saveButtonRef,
}: SnapshotSheetGroupsProps) {
  const inputRefs = useRef(new Map<string, HTMLInputElement>())
  const shown = groups.flatMap((group) => group.rows)

  function handleKeyDown(event: KeyboardEvent, holdingId: string) {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
    // Not a form submit: Enter walks down the rows, and Save is its own deliberate action.
    event.preventDefault()
    const next = shown[shown.findIndex((row) => row.holdingId === holdingId) + 1]
    if (next) inputRefs.current.get(next.holdingId)?.focus()
    else saveButtonRef.current?.focus()
  }

  return groups.map((group) => (
    <Group key={group.accountId} group={group}>
      {group.rows.map((row) => (
        <Row
          key={row.holdingId}
          row={row}
          value={inputs[row.holdingId] ?? ''}
          error={rowError(row.holdingId)}
          onChange={(value) => onInputChange(row.holdingId, value)}
          onKeyDown={(event) => handleKeyDown(event, row.holdingId)}
          inputRef={(element) => {
            if (element) inputRefs.current.set(row.holdingId, element)
            else inputRefs.current.delete(row.holdingId)
          }}
        />
      ))}
    </Group>
  ))
}

function Group({ group, children }: { group: SheetGroup; children: React.ReactNode }) {
  const { t } = useTranslation('investmentSnapshots')
  const headingId = `sheet-group-${group.accountId}`
  return (
    <Box component="section" aria-labelledby={headingId} sx={{ mb: 3 }}>
      <Stack
        direction="row"
        sx={{
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          columnGap: 2,
          px: 0.5,
          mb: 1,
        }}
      >
        <Typography
          id={headingId}
          component="h2"
          sx={{ ...OVERLINE_SX, fontSize: 12, ...WRAP_ANYWHERE }}
        >
          {group.accountName}
        </Typography>
        <Typography sx={{ ...OVERLINE_SX, fontSize: 12 }}>
          {t('sheet.group.needs', { count: group.needing, total: group.rows.length })}
        </Typography>
      </Stack>
      <Paper variant="outlined" sx={{ px: 2.5 }}>
        <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
          {children}
        </Box>
      </Paper>
    </Box>
  )
}

interface RowProps {
  row: SnapshotSheetRow
  value: string
  error: string | undefined
  onChange: (value: string) => void
  onKeyDown: (event: KeyboardEvent) => void
  inputRef: (element: HTMLInputElement | null) => void
}

function Row({ row, value, error, onChange, onKeyDown, inputRef }: RowProps) {
  const { t } = useTranslation('investmentSnapshots')
  const { locale } = useLocale()
  const previous = row.latestSnapshot
  const check = checkBalance(value)
  const difference =
    check.kind === 'valid' ? differenceOf(check.value, previous?.balance ?? null) : null

  return (
    <Box
      component="li"
      sx={{
        display: 'grid',
        gridTemplateColumns: {
          xs: 'minmax(0, 1fr) minmax(64px, auto)',
          sm: 'minmax(0, 1fr) auto 160px 90px',
        },
        columnGap: 1.5,
        rowGap: 1,
        alignItems: 'center',
        py: 1.75,
        '& + li': { borderTop: 1, borderColor: 'divider' },
      }}
    >
      <Box sx={{ minWidth: 0, gridColumn: { xs: '1 / -1', sm: 'auto' }, ...WRAP_ANYWHERE }}>
        <Typography sx={{ fontWeight: 600 }}>{row.productName}</Typography>
        {row.ticker && row.ticker !== row.productName && (
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {row.ticker}
          </Typography>
        )}
      </Box>
      <Stack
        direction={{ xs: 'row', sm: 'column' }}
        sx={{
          gridColumn: { xs: '1 / -1', sm: 'auto' },
          flexWrap: 'wrap',
          alignItems: { xs: 'center', sm: 'flex-end' },
          gap: { xs: 1, sm: 0.25 },
          '& > .MuiChip-root': { alignSelf: { xs: 'center', sm: 'flex-end' } },
        }}
      >
        {previous && (
          <Typography sx={{ fontWeight: 600 }}>{formatMoney(previous.balance, locale)}</Typography>
        )}
        <SnapshotChip date={previous?.date ?? null} needsSnapshot={row.needsSnapshot} />
      </Stack>
      <TextField
        size="small"
        type="number"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={onKeyDown}
        placeholder={previous ? formatMoney(previous.balance, locale) : undefined}
        error={error !== undefined}
        helperText={error}
        inputRef={inputRef}
        slotProps={{
          htmlInput: {
            step: '0.01',
            min: '0',
            inputMode: 'decimal',
            'aria-label': t('sheet.balanceAria', {
              product: row.productName,
              account: row.accountName,
            }),
            style: { textAlign: 'right', scrollMarginBottom: CLEAR_OF_BAR },
          },
        }}
      />
      <Typography
        variant="body2"
        sx={{
          textAlign: 'right',
          fontWeight: 600,
          color:
            difference !== null && difference > 0
              ? 'success.main'
              : difference !== null && difference < 0
                ? 'error.main'
                : 'text.secondary',
        }}
      >
        {difference !== null && (difference > 0 ? '+' : '') + formatMoney(difference, locale)}
      </Typography>
    </Box>
  )
}
