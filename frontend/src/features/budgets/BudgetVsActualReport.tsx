import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, IconButton, Paper, Skeleton, Stack, Typography } from '@mui/material'
import EditOutlinedIcon from '@mui/icons-material/EditOutlined'
import type { BudgetReportLine } from '../../api/budgets/budgets'
import { useBudgetReport } from '../../api/budgets/budgetsQueries'
import { useCategories } from '../../api/categories/categoriesQueries'
import { OVERLINE_SX } from '../../components/display/figureSx'
import { UsageBar } from '../../components/display/UsageBar'
import { fadeInSx } from '../../components/feedback/fadeIn'
import { LoadFailedNotice } from '../../components/feedback/LoadFailedNotice'
import { WRAP_ANYWHERE } from '../../components/layout/layoutSx'
import { combineLoadState, useQueryState } from '../../hooks/queryState'
import { useDelayedFlag } from '../../hooks/useDelayedFlag'
import { formatMoney } from '../../i18n/format'
import { translateSeedName } from '../../i18n/seedNames'
import { useLocale } from '../../providers/locale/useLocale'
import { nameLookup } from '../../utils/nameLookup'
import { OverBudgetChip } from './OverBudgetChip'
import { sortByName } from '../../utils/sortByName'

/** The card is the container: the columns line up only where it is wide enough for all of them. */
const WIDE = '@container (min-width: 560px)'

/** One line, or the header over the lines: stacked when narrow, in columns when wide. */
function rowSx(editable: boolean) {
  const edit = editable ? ' 40px' : ''
  return {
    display: 'grid',
    alignItems: 'center',
    columnGap: 1.5,
    rowGap: 0.75,
    gridTemplateColumns: `minmax(0, 1fr) auto${edit}`,
    gridTemplateAreas: editable
      ? '"name amount edit" "bar bar bar" "status status status"'
      : '"name amount" "bar bar" "status status"',
    [WIDE]: {
      columnGap: 2,
      gridTemplateColumns: `minmax(0, 1.2fr) minmax(0, 2fr) 150px 110px${edit}`,
      gridTemplateAreas: editable ? '"name bar amount status edit"' : '"name bar amount status"',
    },
  }
}

interface BudgetVsActualReportProps {
  /** The month to report on, `YYYY-MM`. */
  month: string
  /** Gives every line an edit button. */
  onEdit?: (line: BudgetReportLine) => void
  /** Inside a card of the caller's (the dashboard): no frame, and the lines stay stacked. */
  embedded?: boolean
}

/**
 * Budget-vs-actual lines for every budgeted category for `month` (F006, redrawn by F045), used by
 * the budgets page and the dashboard. Fetches its own data; what is left and whether a line is over
 * come from the backend (ADR 0038).
 */
export function BudgetVsActualReport({ month, onEdit, embedded }: BudgetVsActualReportProps) {
  const { t } = useTranslation(['budgets', 'common'])
  const { locale } = useLocale()
  const categoriesQuery = useCategories()
  const categories = categoriesQuery.data
  const categoriesState = useQueryState(categoriesQuery)
  const reportQuery = useBudgetReport(month)
  const report = reportQuery.data
  const reportState = useQueryState(reportQuery)

  // The report also names categories, so it waits for that list too (no raw ids in the lines).
  const view = combineLoadState(categoriesState, reportState)
  const showSkeleton = useDelayedFlag(view.loading)
  const categoryName = useMemo(
    () => nameLookup(categories ?? [], (c) => translateSeedName('categories', c.name, t)),
    [categories, t],
  )
  const lines = useMemo(
    () => sortByName(report?.lines ?? [], (line) => categoryName(line.categoryId), locale),
    [report, categoryName, locale],
  )
  const editable = onEdit !== undefined

  return (
    <Box
      component={embedded ? 'div' : Paper}
      {...(!embedded && { variant: 'outlined' })}
      // Only a query container is ever wide enough for the columns: without one the lines stack.
      sx={embedded ? undefined : { px: 2.5, py: 1, containerType: 'inline-size' }}
      aria-busy={view.loading}
    >
      {showSkeleton && <BudgetReportSkeleton />}
      {view.loadError && <LoadFailedNotice message={view.loadError} onRetry={view.reload} />}
      {report !== undefined && categories !== undefined && (
        <Box sx={fadeInSx}>
          {report.lines.length === 0 ? (
            <Typography sx={{ py: embedded ? 0 : 1.5, color: 'text.secondary' }}>
              {t('budgets:report.emptyMonth')}
            </Typography>
          ) : (
            <>
              {/* Each line names its own figures, so the captions are for the eye only. */}
              <Box
                aria-hidden="true"
                sx={{
                  ...rowSx(editable),
                  display: 'none',
                  [WIDE]: { ...rowSx(editable)[WIDE], display: 'grid', pt: 1, pb: 1.5 },
                }}
              >
                <Typography sx={OVERLINE_SX}>{t('budgets:report.columns.category')}</Typography>
                <Typography sx={OVERLINE_SX}>{t('budgets:report.columns.thisMonth')}</Typography>
                <Typography sx={{ ...OVERLINE_SX, textAlign: 'right' }}>
                  {t('budgets:report.columns.spentCap')}
                </Typography>
              </Box>
              <Box
                component="ul"
                aria-label={t('budgets:title')}
                sx={{ listStyle: 'none', m: 0, p: 0 }}
              >
                {lines.map((line) => {
                  const category = categoryName(line.categoryId)
                  return (
                    <Box
                      component="li"
                      key={line.categoryId}
                      sx={{
                        ...rowSx(editable),
                        py: embedded ? 0.875 : 1.75,
                        borderTop: embedded ? 0 : 1,
                        borderColor: 'divider',
                        '&:first-of-type': { borderTop: 0, ...(embedded && { pt: 0 }) },
                        [WIDE]: {
                          ...rowSx(editable)[WIDE],
                          py: 2.25,
                          '&:first-of-type': { borderTop: 1, borderColor: 'divider' },
                        },
                      }}
                    >
                      <Typography
                        variant="body2"
                        sx={{ gridArea: 'name', fontWeight: 600, ...WRAP_ANYWHERE }}
                      >
                        {category}
                      </Typography>
                      <UsageBar
                        ratio={line.cap ? line.actual / line.cap : 0}
                        color={line.overBudget ? 'error' : 'primary'}
                        aria-label={t('budgets:report.usageAria', { category })}
                        sx={{ gridArea: 'bar' }}
                      />
                      <Typography
                        variant="body2"
                        sx={{ gridArea: 'amount', textAlign: 'right', ...WRAP_ANYWHERE }}
                      >
                        <Box component="span" sx={{ fontWeight: 600 }}>
                          {formatMoney(line.actual, locale)}
                        </Box>
                        {line.cap !== null && (
                          <>
                            {' '}
                            <Box component="span" sx={{ color: 'text.secondary' }}>
                              / {formatMoney(line.cap, locale)}
                            </Box>
                          </>
                        )}
                      </Typography>
                      <Box sx={{ gridArea: 'status' }}>
                        {line.overBudget ? (
                          <OverBudgetChip />
                        ) : (
                          <Typography
                            variant="caption"
                            component="div"
                            sx={{ color: 'text.secondary' }}
                          >
                            {line.remaining === null
                              ? t('budgets:noCapYet')
                              : t('budgets:report.left', {
                                  amount: formatMoney(line.remaining, locale),
                                })}
                          </Typography>
                        )}
                      </Box>
                      {onEdit && (
                        <IconButton
                          size="small"
                          aria-label={t('budgets:report.editAria', { category })}
                          onClick={() => onEdit(line)}
                          sx={{ gridArea: 'edit' }}
                        >
                          <EditOutlinedIcon fontSize="small" />
                        </IconButton>
                      )}
                    </Box>
                  )
                })}
              </Box>
            </>
          )}
        </Box>
      )}
    </Box>
  )
}

/** Placeholder for the budget-vs-actual report, sized like three report lines. */
function BudgetReportSkeleton() {
  const { t } = useTranslation('budgets')
  return (
    <Box role="status" aria-label={t('report.loadingAria')} sx={{ py: 1 }}>
      {[0, 1, 2].map((line) => (
        <Box key={line} sx={{ mb: 2 }}>
          <Stack direction="row" sx={{ justifyContent: 'space-between', mb: 0.5 }}>
            <Skeleton variant="text" width="25%" sx={{ typography: 'body2' }} />
            <Skeleton variant="text" width="15%" sx={{ typography: 'body2' }} />
          </Stack>
          <Skeleton variant="rounded" height={8} />
        </Box>
      ))}
    </Box>
  )
}
