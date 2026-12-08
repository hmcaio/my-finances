import { Fragment, useId, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Box,
  Collapse,
  IconButton,
  Paper,
  Stack,
  Table,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
  type SxProps,
  type Theme,
} from '@mui/material'
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown'
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp'
import type { LoadState } from '../../hooks/queryState'
import { useBreakpointBand } from '../../hooks/useBreakpointBand'
import { fadeInSx } from '../feedback/fadeIn'
import { DataTableBody } from './DataTableBody'
import { WRAP_ANYWHERE } from '../layout/layoutSx'

export interface ResponsiveColumn<T> {
  /** Stable id (React key). */
  key: string
  /** Header cell content; also the label of the field in the generic card. */
  header: ReactNode
  /** The cell / card-field content. Inline-edit inputs go here, driven by the page's edit state. */
  render: (row: T) => ReactNode
  /**
   * How the generic card shows this column. `primary`: the card title. `secondary`: a muted line
   * under the title. `hideOnCard`: omitted from the card (still in the table). Unset: a labelled
   * "header: value" line.
   */
  role?: 'primary' | 'secondary' | 'hideOnCard'
  /** On tablet (`sm` to below `lg`) `low` columns are hidden to fit the table (a chevron on each
   * row expands them as label/value pairs); default `high`. */
  tabletPriority?: 'high' | 'low'
  align?: 'left' | 'right' | 'center'
}

export interface ResponsiveTableProps<T> {
  columns: ResponsiveColumn<T>[]
  /** `undefined` until loaded, like query data. */
  rows: T[] | undefined
  getRowKey: (row: T) => string
  /** Same `LoadState` (or `combineLoadState`) `DataTableBody` takes: skeleton, failure + Retry. */
  state: LoadState
  onRetry?: () => void
  /** Row actions (edit/delete icon buttons, `InlineEditActions`): the last table column, and the
   * footer of the generic card, so both modes offer the same buttons. */
  actions?: (row: T) => ReactNode
  /** Header text of the actions column. */
  actionsLabel?: string
  emptyMessage?: string
  /** Replaces the generic card for screens it can't serve; it receives the rendered `actions`. */
  renderCard?: (row: T, actions: ReactNode) => ReactNode
  /** Placeholder rows while the first fetch is in flight. */
  skeletonRows?: number
  /** For a list inside a section that already has an outline (the account detail page): the table
   * drops its own outlined frame so borders don't nest. Cards keep theirs. */
  embedded?: boolean
  'aria-label'?: string
}

/**
 * Table on tablet and desktop, cards below `sm` (F021). Columns are declared once. Tablet keeps the
 * table and drops `tabletPriority: 'low'` columns; desktop shows all. A table with one or two data
 * columns stays a table at every size, since a card adds nothing. Loading, first-load failure and
 * the empty state reuse `DataTableBody`/`LoadFailedNotice` in both modes (on mobile the skeleton and
 * failure row are a one-column table), so first-load and refetch behaviour is identical.
 */
export function ResponsiveTable<T>({
  columns,
  rows,
  getRowKey,
  state,
  onRetry,
  actions,
  actionsLabel,
  emptyMessage,
  renderCard,
  skeletonRows,
  embedded = false,
  'aria-label': ariaLabel,
}: ResponsiveTableProps<T>) {
  const { t } = useTranslation()
  const resolvedActionsLabel = actionsLabel ?? t('actions.actions')
  const resolvedEmptyMessage = emptyMessage ?? t('table.noItemsFound')
  const band = useBreakpointBand()
  const idPrefix = useId()
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set())
  const asCards = band === 'mobile' && columns.length >= 3

  if (asCards && !state.loading && !state.loadError) {
    return (
      <Box sx={fadeInSx}>
        {rows?.length === 0 ? (
          <Typography align="center" sx={{ color: 'text.secondary', py: 2 }}>
            {resolvedEmptyMessage}
          </Typography>
        ) : (
          <Stack
            component="ul"
            aria-label={ariaLabel}
            sx={{ listStyle: 'none', m: 0, p: 0, gap: 1.5 }}
          >
            {rows?.map((row) => {
              const rowActions = actions?.(row)
              return (
                <li key={getRowKey(row)}>
                  {renderCard ? (
                    renderCard(row, rowActions)
                  ) : (
                    <GenericCard columns={columns} row={row} actions={rowActions} />
                  )}
                </li>
              )
            })}
          </Stack>
        )}
      </Box>
    )
  }

  const visible = band === 'tablet' ? columns.filter((c) => c.tabletPriority !== 'low') : columns
  const hidden = band === 'tablet' ? columns.filter((c) => c.tabletPriority === 'low') : []
  const expandable = hidden.length > 0
  // Mobile card mode reaches here only while loading or failed: a single placeholder column.
  const bodyColumns = asCards ? 1 : visible.length + (actions ? 1 : 0) + (expandable ? 1 : 0)

  function toggle(key: string) {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (!next.delete(key)) next.add(key)
      return next
    })
  }

  return (
    <TableContainer
      component={embedded ? 'div' : Paper}
      {...(embedded ? {} : { variant: 'outlined' as const })}
    >
      <Table size="small" aria-label={ariaLabel}>
        {!asCards && (
          <TableHead>
            <TableRow>
              {expandable && (
                <TableCell padding="checkbox">
                  <Box component="span" sx={VISUALLY_HIDDEN}>
                    {t('table.detailsColumnLabel')}
                  </Box>
                </TableCell>
              )}
              {visible.map((column) => (
                <TableCell key={column.key} align={column.align}>
                  {column.header}
                </TableCell>
              ))}
              {actions && <TableCell align="right">{resolvedActionsLabel}</TableCell>}
            </TableRow>
          </TableHead>
        )}
        <DataTableBody
          state={state}
          onRetry={onRetry}
          columns={bodyColumns}
          rows={skeletonRows}
          actionsColumn={!asCards && actions !== undefined}
        >
          {rows?.length === 0 && (
            <TableRow>
              <TableCell colSpan={bodyColumns} align="center">
                <Typography sx={{ color: 'text.secondary' }}>{resolvedEmptyMessage}</Typography>
              </TableCell>
            </TableRow>
          )}
          {rows?.map((row) => {
            const key = getRowKey(row)
            const open = expandable && expanded.has(key)
            const detailId = `${idPrefix}-details-${key}`
            return (
              <Fragment key={key}>
                <TableRow>
                  {expandable && (
                    <TableCell padding="checkbox">
                      <IconButton
                        size="small"
                        aria-label={open ? t('table.hideDetails') : t('table.showDetails')}
                        aria-expanded={open}
                        aria-controls={detailId}
                        onClick={() => toggle(key)}
                      >
                        {open ? (
                          <KeyboardArrowUpIcon fontSize="small" />
                        ) : (
                          <KeyboardArrowDownIcon fontSize="small" />
                        )}
                      </IconButton>
                    </TableCell>
                  )}
                  {visible.map((column) => (
                    <TableCell key={column.key} align={column.align}>
                      {column.render(row)}
                    </TableCell>
                  ))}
                  {actions && (
                    // Never wraps: a column squeezed by a wide neighbour would stack the buttons
                    // and make every row taller (issue #324).
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                      {actions(row)}
                    </TableCell>
                  )}
                </TableRow>
                {expandable && (
                  <TableRow id={detailId}>
                    {/* Padding lives inside the Collapse so a closed row has no height or border. */}
                    <TableCell
                      colSpan={bodyColumns}
                      sx={{ p: 0, borderBottom: open ? undefined : 'none' }}
                    >
                      <Collapse in={open} timeout="auto" unmountOnExit>
                        <Box sx={{ px: 2, py: 1.5 }}>
                          <FieldList columns={hidden} row={row} />
                        </Box>
                      </Collapse>
                    </TableCell>
                  </TableRow>
                )}
              </Fragment>
            )
          })}
        </DataTableBody>
      </Table>
    </TableContainer>
  )
}

function GenericCard<T>({
  columns,
  row,
  actions,
}: {
  columns: ResponsiveColumn<T>[]
  row: T
  actions: ReactNode
}) {
  const primary = columns.filter((c) => c.role === 'primary')
  const secondary = columns.filter((c) => c.role === 'secondary')
  const fields = columns.filter((c) => c.role === undefined)
  return (
    <Paper variant="outlined" sx={{ p: 1.5 }}>
      {primary.map((c) => (
        <Typography key={c.key} variant="subtitle1" component="div" sx={WRAP_ANYWHERE}>
          {c.render(row)}
        </Typography>
      ))}
      {secondary.map((c) => (
        <Typography
          key={c.key}
          variant="body2"
          component="div"
          sx={{ color: 'text.secondary', ...WRAP_ANYWHERE }}
        >
          {c.render(row)}
        </Typography>
      ))}
      {fields.length > 0 && <FieldList columns={fields} row={row} sx={{ mt: 1 }} />}
      {actions && (
        <Stack direction="row" sx={{ justifyContent: 'flex-end', mt: 1 }}>
          {actions}
        </Stack>
      )}
    </Paper>
  )
}

/** Screen-reader-only text (MUI's `visuallyHidden` lives in `@mui/utils`, not a direct dependency). */
const VISUALLY_HIDDEN = {
  position: 'absolute',
  // Pixel strings: in `sx`, a bare `1` means 100%, which made the clipped span as wide as the page.
  width: '1px',
  height: '1px',
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
} as const

/** "Header: value" pairs: the generic card's labelled fields and a tablet row's expanded details. */
function FieldList<T>({
  columns,
  row,
  sx,
}: {
  columns: ResponsiveColumn<T>[]
  row: T
  sx?: SxProps<Theme>
}) {
  return (
    <Box
      component="dl"
      sx={[
        {
          m: 0,
          display: 'grid',
          // The label gives way first: an `auto` label column breaks amounts apart in a narrow card.
          gridTemplateColumns: 'minmax(0, 1fr) fit-content(60%)',
          columnGap: 2,
          rowGap: 0.5,
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {columns.map((c) => (
        <Box key={c.key} sx={{ display: 'contents' }}>
          <Typography component="dt" variant="body2" sx={{ color: 'text.secondary' }}>
            {c.header}
          </Typography>
          <Typography
            component="dd"
            variant="body2"
            sx={{ m: 0, textAlign: 'right', ...WRAP_ANYWHERE }}
          >
            {c.render(row)}
          </Typography>
        </Box>
      ))}
    </Box>
  )
}
