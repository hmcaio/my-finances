import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, Button, Collapse, Skeleton, Typography } from '@mui/material'
import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDown'
import ArrowDropUpIcon from '@mui/icons-material/ArrowDropUp'
import type { ValueSeriesPoint } from '../../../../api/investments/products/investmentValueSeries'
import { CHART_HEIGHT } from '../../../../components/charts/ChartSvg'
import { TitledCard } from '../../../../components/display/TitledCard'
import { LoadFailedNotice } from '../../../../components/feedback/LoadFailedNotice'
import {
  ResponsiveTable,
  type ResponsiveColumn,
} from '../../../../components/table/ResponsiveTable'
import type { LoadState } from '../../../../hooks/queryState'
import { formatMoney, formatMonthYear, formatQuantity } from '../../../../i18n/format'
import { useLocale } from '../../../../providers/locale/useLocale'
import { ValueOverTimeChart } from '../../overview/components/ValueOverTimeChart'

interface ProductOverviewTabProps {
  points: ValueSeriesPoint[]
  state: LoadState
}

/** A product's value over time, with the monthly numbers behind "Show table" (F049). */
export function ProductOverviewTab({ points, state }: ProductOverviewTabProps) {
  const { t } = useTranslation('investmentProducts')
  const [tableOpen, setTableOpen] = useState(false)
  const tableId = useId()
  const title = t('detail.overview.title')
  const empty = points.every((p) => p.value === null && p.contributedToDate === 0)

  return (
    <TitledCard
      title={title}
      action={
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('detail.overview.period')}
        </Typography>
      }
    >
      {state.loadError ? (
        <LoadFailedNotice message={state.loadError} onRetry={state.reload} />
      ) : state.loading ? (
        <Skeleton variant="rounded" height={CHART_HEIGHT} />
      ) : (
        <>
          {empty ? (
            <Typography sx={{ color: 'text.secondary' }}>{t('chart.noData')}</Typography>
          ) : (
            <ValueOverTimeChart points={points} label={title} />
          )}
          <Box sx={{ mt: 1 }}>
            <Button
              size="small"
              aria-expanded={tableOpen}
              aria-controls={tableId}
              endIcon={tableOpen ? <ArrowDropUpIcon /> : <ArrowDropDownIcon />}
              onClick={() => setTableOpen((open) => !open)}
            >
              {tableOpen ? t('detail.overview.hideTable') : t('detail.overview.showTable')}
            </Button>
            <Collapse id={tableId} in={tableOpen} unmountOnExit>
              <MonthlyTable points={points} state={state} />
            </Collapse>
          </Box>
        </>
      )}
    </TitledCard>
  )
}

function MonthlyTable({ points, state }: ProductOverviewTabProps) {
  const { t } = useTranslation('investmentProducts')
  const { locale } = useLocale()
  const hasUnits = points.some((p) => p.units !== null)

  const columns: ResponsiveColumn<ValueSeriesPoint>[] = [
    {
      key: 'month',
      header: t('detail.monthlyColumns.month'),
      role: 'primary',
      render: (p) => formatMonthYear(p.month, locale),
    },
    {
      key: 'value',
      header: t('detail.monthlyColumns.value'),
      align: 'right',
      render: (p) => (p.value === null ? '-' : formatMoney(p.value, locale)),
    },
    {
      key: 'contributed',
      header: t('detail.monthlyColumns.contributed'),
      align: 'right',
      render: (p) => formatMoney(p.contributed, locale),
    },
    ...(hasUnits
      ? ([
          {
            key: 'units',
            header: t('detail.monthlyColumns.units'),
            align: 'right',
            render: (p: ValueSeriesPoint) =>
              p.units === null ? '-' : formatQuantity(p.units, locale),
          },
        ] satisfies ResponsiveColumn<ValueSeriesPoint>[])
      : []),
  ]

  return (
    <ResponsiveTable
      aria-label={t('detail.monthlyValuesAria')}
      embedded
      columns={columns}
      rows={points}
      getRowKey={(p) => p.month}
      state={state}
      onRetry={state.reload}
      emptyMessage={t('detail.emptyMonthly')}
    />
  )
}
