import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Box,
  Chip,
  Paper,
  Table,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material'
import type { RecurringTemplate } from '../../api/recurringTemplates/recurringTemplates'
import { CARD_TITLE_SX } from '../../components/display/cardSx'
import { OVERLINE_SX } from '../../components/display/figureSx'
import { VISUALLY_HIDDEN_SX, WRAP_ANYWHERE } from '../../components/layout/layoutSx'
import { DataTableBody } from '../../components/table/DataTableBody'
import type { LoadState } from '../../hooks/queryState'
import { useBreakpointBand } from '../../hooks/useBreakpointBand'
import { formatMoney } from '../../i18n/format'
import { useLocale } from '../../providers/locale/useLocale'
import { RecurringTemplateRowActions } from './RecurringTemplateRowActions'

interface RecurringTemplatesTableProps {
  /** `undefined` until loaded. */
  templates: RecurringTemplate[] | undefined
  state: LoadState
  onRetry: () => void
  categoryName: (id: string) => string
  accountName: (id: string) => string
  isIncome: (categoryId: string) => boolean
  togglingId: string | null
  onEdit: (template: RecurringTemplate) => void
  onToggle: (template: RecurringTemplate) => void
}

/**
 * The templates card (F045): a table at every width, since day, description and amount fit a phone.
 * Category goes below desktop; account and status go on a phone, where an inactive row says so
 * under its description.
 */
export function RecurringTemplatesTable({
  templates,
  state,
  onRetry,
  categoryName,
  accountName,
  isIncome,
  togglingId,
  onEdit,
  onToggle,
}: RecurringTemplatesTableProps) {
  const { t } = useTranslation(['recurringTemplates', 'common'])
  const { locale } = useLocale()
  const band = useBreakpointBand()
  const headingId = useId()
  const phone = band === 'mobile'
  const showCategory = band === 'desktop'
  const columns = phone ? 4 : showCategory ? 7 : 6
  const head = { ...OVERLINE_SX, borderBottom: 1, borderColor: 'divider' }
  const cell = { px: { xs: 0.75, sm: 1.5 }, py: 1.25 }

  return (
    <Paper component="section" variant="outlined" sx={{ p: { xs: 1.5, sm: 2.5 } }}>
      <Typography id={headingId} component="h2" sx={{ ...CARD_TITLE_SX, mb: 1, px: 0.5 }}>
        {t('recurringTemplates:templatesTitle')}
      </Typography>
      <TableContainer>
        <Table
          size="small"
          aria-label={t('recurringTemplates:aria')}
          sx={{
            // The theme's own divider: a cell's default border is near black in dark mode.
            '& .MuiTableCell-root': { borderColor: 'divider' },
            '& tbody tr:last-of-type > .MuiTableCell-root': { borderBottom: 0 },
          }}
        >
          <TableHead>
            <TableRow>
              <TableCell sx={{ ...head, ...cell }}>{t('recurringTemplates:columns.day')}</TableCell>
              <TableCell sx={{ ...head, ...cell }}>
                {t('recurringTemplates:columns.description')}
              </TableCell>
              {showCategory && (
                <TableCell sx={{ ...head, ...cell }}>
                  {t('recurringTemplates:columns.category')}
                </TableCell>
              )}
              {!phone && (
                <TableCell sx={{ ...head, ...cell }}>
                  {t('recurringTemplates:columns.account')}
                </TableCell>
              )}
              <TableCell align="right" sx={{ ...head, ...cell }}>
                {t('recurringTemplates:columns.amount')}
              </TableCell>
              {!phone && (
                <TableCell sx={{ ...head, ...cell }}>
                  {t('recurringTemplates:columns.status')}
                </TableCell>
              )}
              <TableCell sx={{ ...head, px: 0 }}>
                <Box component="span" sx={VISUALLY_HIDDEN_SX}>
                  {t('common:actions.actions')}
                </Box>
              </TableCell>
            </TableRow>
          </TableHead>
          <DataTableBody state={state} onRetry={onRetry} columns={columns}>
            {templates?.length === 0 && (
              <TableRow>
                <TableCell colSpan={columns} align="center">
                  <Typography sx={{ color: 'text.secondary' }}>
                    {t('recurringTemplates:emptyList')}
                  </Typography>
                </TableCell>
              </TableRow>
            )}
            {templates?.map((template) => {
              const income = isIncome(template.categoryId)
              const muted = !template.active
              const text = { ...cell, color: muted ? 'text.secondary' : 'text.primary' }
              return (
                <TableRow key={template.id}>
                  <TableCell sx={text}>{template.currentDayOfMonth ?? '—'}</TableCell>
                  <TableCell sx={{ ...text, ...WRAP_ANYWHERE, fontWeight: muted ? 400 : 600 }}>
                    {template.description}
                    {phone && muted && (
                      <Typography variant="caption" sx={{ display: 'block' }}>
                        {t('recurringTemplates:statusStopped')}
                      </Typography>
                    )}
                  </TableCell>
                  {showCategory && (
                    <TableCell sx={text}>{categoryName(template.categoryId)}</TableCell>
                  )}
                  {!phone && <TableCell sx={text}>{accountName(template.accountId)}</TableCell>}
                  <TableCell
                    align="right"
                    sx={{
                      ...text,
                      whiteSpace: 'nowrap',
                      fontWeight: 600,
                      color: muted ? 'text.secondary' : income ? 'primary.main' : 'error.main',
                    }}
                  >
                    {template.currentAmount !== null
                      ? `${income ? '+' : '−'} ${formatMoney(template.currentAmount, locale)}`
                      : t('recurringTemplates:noCapYet')}
                  </TableCell>
                  {!phone && (
                    <TableCell sx={cell}>
                      <Chip
                        size="small"
                        label={t(
                          template.active
                            ? 'recurringTemplates:statusActive'
                            : 'recurringTemplates:statusStopped',
                        )}
                        sx={(theme) => {
                          const tone = theme.palette.tones?.[template.active ? 'teal' : 'grey']
                          return { bgcolor: tone?.background, color: tone?.text, fontWeight: 600 }
                        }}
                      />
                    </TableCell>
                  )}
                  <TableCell align="right" sx={{ px: 0, width: 40 }}>
                    <RecurringTemplateRowActions
                      template={template}
                      toggling={togglingId === template.id}
                      onEdit={onEdit}
                      onToggle={onToggle}
                    />
                  </TableCell>
                </TableRow>
              )
            })}
          </DataTableBody>
        </Table>
      </TableContainer>
    </Paper>
  )
}
