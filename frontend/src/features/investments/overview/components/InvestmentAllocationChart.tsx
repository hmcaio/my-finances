import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, Button, Skeleton, Stack, Typography } from '@mui/material'
import type { AllocationRow } from '../../../../api/investments/allocation/investmentAllocation'
import { useInvestmentAllocation } from '../../../../api/investments/allocation/investmentAllocationQueries'
import { fadeInSx } from '../../../../components/feedback/fadeIn'
import { LoadFailedNotice } from '../../../../components/feedback/LoadFailedNotice'
import { combineLoadState, useQueryState } from '../../../../hooks/queryState'
import { useDelayedFlag } from '../../../../hooks/useDelayedFlag'
import { useLocale } from '../../../../providers/locale/useLocale'
import { formatMoney, formatNumber } from '../../../../i18n/format'
import { translateSeedName } from '../../../../i18n/seedNames'
import {
  CENTER,
  INNER_RADIUS,
  RADIUS,
  SIZE,
  SLICE_COLORS,
  VISUALLY_HIDDEN,
} from '../lib/donutGeometry'
import { FIGURE_SX } from '../../../../components/display/figureSx'

const COMPACT_SIZE = 132
const COMPACT_INNER_RADIUS = 66

interface Slice {
  key: string
  label: string
  value: number
  percentage: number
  needsSnapshot: boolean
  color: string
  /** Set for a category slice: clicking it drills into that category's sub-categories. */
  categoryId: string | null
}

function pointOnCircle(angle: number, radius: number): [number, number] {
  return [CENTER + radius * Math.sin(angle), CENTER - radius * Math.cos(angle)]
}

/** The SVG path of a donut segment from `start` to `end` (radians, clockwise from 12 o'clock). */
function segmentPath(start: number, end: number, innerRadius: number): string {
  // A full circle can't be one arc: split it in two halves.
  if (end - start >= Math.PI * 2 - 1e-6) {
    const middle = start + Math.PI
    return `${segmentPath(start, middle, innerRadius)} ${segmentPath(middle, start + Math.PI * 2 - 1e-4, innerRadius)}`
  }
  const large = end - start > Math.PI ? 1 : 0
  const [x1, y1] = pointOnCircle(start, RADIUS)
  const [x2, y2] = pointOnCircle(end, RADIUS)
  const [x3, y3] = pointOnCircle(end, innerRadius)
  const [x4, y4] = pointOnCircle(start, innerRadius)
  return [
    `M${x1},${y1}`,
    `A${RADIUS},${RADIUS} 0 ${large} 1 ${x2},${y2}`,
    `L${x3},${y3}`,
    `A${innerRadius},${innerRadius} 0 ${large} 0 ${x4},${y4}`,
    'Z',
  ].join(' ')
}

/**
 * Allocation of investments by category, drilling into sub-categories on click (F009 spec): the
 * latest snapshot of every product, grouped. A prop-less widget that fetches its own data on mount
 * (`docs/conventions/frontend-data-loading.md`, embedded widgets), so F012's dashboard can drop it
 * in. A footnote explains the asterisk on any slice with a product whose latest trade is newer
 * than its latest snapshot (`needsSnapshot`), i.e. whose value may be out of date.
 *
 * Both groupings are fetched up front, so drilling in is instant: the drill-down shows the category
 * row's total and each sub-category's share of it, all from the response (ADR 0038). Hand-drawn SVG
 * donut, no chart dependency.
 *
 * `compact` is the dashboard card (F045): a smaller, thinner ring, the total beside it instead of
 * inside it, and percentages alone in the legend (each amount stays in its slice's tooltip).
 *
 * Responsive (F021): the fixed 200px donut plus its legend already sit in a `flexWrap` row, so the
 * legend drops below the donut on a narrow phone rather than overflowing; the one real fix is a
 * legend category button's `white-space: normal` override, since MUI's `Button` otherwise forces
 * `nowrap` and a long category name would push the row wider than the screen.
 */
export function InvestmentAllocationChart({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation('investments')
  const { locale } = useLocale()
  const categoryQuery = useInvestmentAllocation({ groupBy: 'CATEGORY' })
  const byCategory = categoryQuery.data
  const categoryState = useQueryState(categoryQuery)
  const subcategoryQuery = useInvestmentAllocation({ groupBy: 'SUBCATEGORY' })
  const bySubcategory = subcategoryQuery.data
  const subcategoryState = useQueryState(subcategoryQuery)
  const [drilledCategoryId, setDrilledCategoryId] = useState<string | null>(null)

  const state = combineLoadState(categoryState, subcategoryState)
  const size = compact ? COMPACT_SIZE : SIZE
  const showSkeleton = useDelayedFlag(state.loading)

  const drilledCategory =
    byCategory?.rows.find((row) => row.categoryId === drilledCategoryId) ?? null
  const slices = useMemo<Slice[]>(() => {
    const rows: AllocationRow[] =
      drilledCategory && bySubcategory
        ? bySubcategory.rows.filter((row) => row.categoryId === drilledCategory.categoryId)
        : (byCategory?.rows ?? [])
    return rows.map((row, index) => ({
      key: `${row.categoryId}/${row.subcategoryId ?? ''}`,
      label: drilledCategory
        ? row.subcategoryName
          ? translateSeedName('investmentSubcategories', row.subcategoryName, t)
          : t('allocation.noSubcategory')
        : row.categoryName
          ? translateSeedName('investmentCategories', row.categoryName, t)
          : '',
      value: row.totalValue,
      // `null` is a share of a zero total, shown as 0.0.
      percentage: (drilledCategory ? row.percentageOfCategory : row.percentage) ?? 0,
      needsSnapshot: row.needsSnapshot,
      color: SLICE_COLORS[index % SLICE_COLORS.length],
      categoryId: drilledCategory ? null : row.categoryId,
    }))
  }, [byCategory, bySubcategory, drilledCategory, t])

  const total = drilledCategory?.totalValue ?? byCategory?.totals.totalValue ?? 0
  const anyStale = slices.some((slice) => slice.needsSnapshot)

  // Slice angles in order; zero-value slices (a stale product with no value yet) stay in the
  // legend only.
  const drawn = slices.filter((slice) => slice.value > 0)
  const ringValue = drawn.reduce((sum, slice) => sum + slice.value, 0)
  const arcs = drawn.map((slice, index) => {
    const before = drawn.slice(0, index).reduce((sum, s) => sum + s.value, 0)
    return {
      slice,
      start: (before / ringValue) * Math.PI * 2,
      end: ((before + slice.value) / ringValue) * Math.PI * 2,
    }
  })

  if (state.loadError) {
    return (
      <LoadFailedNotice
        message={state.loadError}
        onRetry={() => {
          state.reload()
        }}
      />
    )
  }
  if (showSkeleton) {
    return (
      <Box role="status" aria-label={t('allocation.loadingAria')}>
        <Box component="span" sx={VISUALLY_HIDDEN}>
          {t('allocation.loading')}
        </Box>
        <Skeleton variant="rounded" height={size} />
      </Box>
    )
  }
  // Before the delayed skeleton shows, the chart's space is already held.
  if (!byCategory || !bySubcategory) return <Box sx={{ minHeight: size }} />

  if (byCategory.rows.length === 0) {
    return (
      <Typography sx={{ color: 'text.secondary', ...fadeInSx }}>
        {t('allocation.emptyValues')}
      </Typography>
    )
  }

  const drilledCategoryName = drilledCategory?.categoryName
    ? translateSeedName('investmentCategories', drilledCategory.categoryName, t)
    : ''

  const innerRadius = compact ? COMPACT_INNER_RADIUS : INNER_RADIUS
  const legendText = compact ? { fontSize: 14 } : undefined

  return (
    <Box sx={fadeInSx}>
      {drilledCategory && (
        <Stack direction="row" sx={{ alignItems: 'center', gap: 1, mb: 1 }}>
          <Button size="small" onClick={() => setDrilledCategoryId(null)}>
            {t('allocation.allCategories')}
          </Button>
          <Typography variant="subtitle1">{drilledCategoryName}</Typography>
        </Stack>
      )}
      <Stack
        direction="row"
        sx={{ gap: compact ? 2.5 : 4, alignItems: 'center', flexWrap: 'wrap' }}
      >
        <Box
          component="svg"
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          role="img"
          aria-label={
            drilledCategory
              ? t('allocation.subcategoryOfAria', { category: drilledCategoryName })
              : t('allocation.categoryAria')
          }
          sx={{ width: size, height: size, flexShrink: 0 }}
        >
          {arcs.map(({ slice, start, end }) => {
            const percentage = formatNumber(slice.percentage, locale, 1)
            return (
              <path
                key={slice.key}
                d={segmentPath(start, end, innerRadius)}
                fill={slice.color}
                stroke="none"
                onClick={
                  slice.categoryId ? () => setDrilledCategoryId(slice.categoryId) : undefined
                }
                style={{ cursor: slice.categoryId ? 'pointer' : 'default' }}
              >
                <title>
                  {t('allocation.sliceTooltip', {
                    label: slice.label,
                    value: formatMoney(slice.value, locale),
                    percentage,
                  })}
                </title>
              </path>
            )
          })}
          {!compact && (
            <text
              x={CENTER}
              y={CENTER}
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize="14"
              fill="currentColor"
            >
              {formatMoney(total, locale)}
            </text>
          )}
        </Box>

        <Box>
          {compact && (
            <Typography sx={{ ...FIGURE_SX, fontSize: 20, mb: 0.5 }}>
              {formatMoney(total, locale)}
            </Typography>
          )}
          <Box
            component="ul"
            aria-label={t('allocation.legendAria')}
            sx={{ listStyle: 'none', p: 0, m: 0 }}
          >
            {slices.map((slice) => {
              const percentage = formatNumber(slice.percentage, locale, 1)
              const content = (
                <>
                  <Box
                    component="span"
                    aria-hidden="true"
                    sx={{
                      display: 'inline-block',
                      width: compact ? 10 : 12,
                      height: compact ? 10 : 12,
                      borderRadius: compact ? '3px' : '50%',
                      bgcolor: slice.color,
                      mr: 1,
                    }}
                  />
                  <Typography component="span" sx={{ mr: compact ? 0.75 : 2, ...legendText }}>
                    {slice.label}
                    {slice.needsSnapshot ? '*' : ''}
                  </Typography>
                  {compact ? (
                    <Typography component="span" sx={{ fontWeight: 700, ...legendText }}>
                      {percentage}%
                    </Typography>
                  ) : (
                    <Typography component="span" sx={{ color: 'text.secondary' }}>
                      {formatMoney(slice.value, locale)} ({percentage}%)
                    </Typography>
                  )}
                </>
              )
              return (
                <Box component="li" key={slice.key} sx={{ py: 0.25 }}>
                  {slice.categoryId ? (
                    <Button
                      size="small"
                      color="inherit"
                      sx={{
                        textTransform: 'none',
                        justifyContent: 'flex-start',
                        // MUI's Button defaults to `white-space: nowrap`, which would force this
                        // row wider than a phone screen for a long category name (F021).
                        whiteSpace: 'normal',
                        textAlign: 'left',
                        // Flush with the total above, as the swatch of a plain row is.
                        ...(compact && { px: 0, minWidth: 0 }),
                      }}
                      aria-label={t('allocation.showSubcategoriesAria', { label: slice.label })}
                      onClick={() => setDrilledCategoryId(slice.categoryId)}
                    >
                      {content}
                    </Button>
                  ) : (
                    <Box sx={{ px: compact ? 0 : 1, py: 0.5 }}>{content}</Box>
                  )}
                </Box>
              )
            })}
          </Box>
        </Box>
      </Stack>
      {anyStale && (
        <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mt: 2 }}>
          {t('allocation.staleFootnote')}
        </Typography>
      )}
    </Box>
  )
}
