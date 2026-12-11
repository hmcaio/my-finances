import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Alert,
  Box,
  MenuItem,
  Paper,
  Select,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material'
import { useAccounts } from '../../api/accounts/accountsQueries'
import { useCategories } from '../../api/categories/categoriesQueries'
import { useVehicles } from '../../api/vehicles/vehiclesQueries'
import { defaultErrorMessage } from '../../api/core/apiError'
import {
  expectedReportFileName,
  REPORT_TYPES,
  reversedRangeMessage,
  type ReportFilter,
  type ReportFilterDimension,
  type ReportType,
} from '../../api/reports/reports'
import { useDownloadReports } from '../../api/reports/reportsQueries'
import { OVERLINE_SX } from '../../components/display/figureSx'
import { ErrorAlert } from '../../components/feedback/ErrorAlert'
import { MonthPicker } from '../../components/inputs/MonthPicker'
import { SELECT_MIN_WIDTH_WIDE } from '../../components/layout/layoutSx'
import { ResponsiveFilterBar } from '../../components/layout/ResponsiveFilterBar'
import { useQueryState } from '../../hooks/queryState'
import { translateSeedName } from '../../i18n/seedNames'
import { translateKey } from '../../i18n/translate'
import { PageContainer } from '../../components/layout/PageContainer'
import { PageHeader } from '../../components/layout/PageHeader'
import { DateField } from '../../components/inputs/DateField'
import { GenerateBar } from './components/GenerateBar'
import { ReportCard } from './components/ReportCard'

/**
 * Reports (F030, F046, PRD S6.9): one selectable card per curated report, one shared filter card
 * showing only the dimensions a selected report uses, and a bar that says what will download. One
 * file downloads as it is; two or more, or a single report that renders two (FII portfolio,
 * Budgets &amp; spending), come as a ZIP - the backend decides, this page just triggers the request.
 */
export function ReportsPage() {
  const { t } = useTranslation('reports')
  const [selected, setSelected] = useState<ReportType[]>([])
  const [filter, setFilter] = useState<ReportFilter>({})
  const [error, setError] = useState<string | null>(null)
  const [downloaded, setDownloaded] = useState(false)

  const accountsQuery = useAccounts(true)
  const accounts = accountsQuery.data
  useQueryState(accountsQuery, setError)
  const categoriesQuery = useCategories()
  const categories = categoriesQuery.data
  useQueryState(categoriesQuery, setError)
  const vehiclesQuery = useVehicles()
  const vehicles = vehiclesQuery.data
  useQueryState(vehiclesQuery, setError)
  const downloadMutation = useDownloadReports()

  const activeDimensions = useMemo(() => {
    const dims = new Set<ReportFilterDimension>()
    for (const info of REPORT_TYPES) {
      if (selected.includes(info.type)) {
        info.dimensions.forEach((d) => dims.add(d))
      }
    }
    return dims
  }, [selected])

  function toggleType(type: ReportType) {
    setDownloaded(false)
    setSelected((prev) => (prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type]))
  }

  function update(patch: Partial<ReportFilter>) {
    setFilter((prev) => ({ ...prev, ...patch }))
    setDownloaded(false)
  }

  function clearFilters() {
    setFilter({})
    setDownloaded(false)
  }

  const activeFilterCount = Object.values(filter).filter(Boolean).length

  async function handleGenerate() {
    setError(null)
    setDownloaded(false)
    if (filter.dateFrom && filter.dateTo && filter.dateFrom > filter.dateTo) {
      setError(reversedRangeMessage())
      return
    }
    try {
      await downloadMutation.mutateAsync({ types: selected, filter })
      setDownloaded(true)
    } catch (err) {
      setError(defaultErrorMessage(err))
    }
  }

  return (
    <PageContainer>
      <PageHeader title={t('title')} info={t('subtitle')} />

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 250px), 1fr))',
          gap: 1.5,
          mb: 2,
        }}
      >
        {REPORT_TYPES.map((info) => (
          <ReportCard
            key={info.type}
            name={translateKey(t, info.labelKey)}
            description={translateKey(t, info.descriptionKey)}
            formats={info.formats.join(' · ')}
            selected={selected.includes(info.type)}
            onToggle={() => toggleType(info.type)}
          />
        ))}
      </Box>

      {activeDimensions.size > 0 && (
        <Paper variant="outlined" sx={{ p: 2.5 }}>
          <Typography component="h2" sx={{ ...OVERLINE_SX, mb: 1.5 }}>
            {t('filtersTitle')}
          </Typography>
          <ResponsiveFilterBar
            activeCount={activeFilterCount}
            onClear={clearFilters}
            sx={{ mb: 0 }}
          >
            {activeDimensions.has('dateRange') && (
              <>
                <DateField
                  label={t('filters.from')}
                  size="small"
                  clearable
                  value={filter.dateFrom ?? ''}
                  onChange={(value) => update({ dateFrom: value || undefined })}
                />
                <DateField
                  label={t('filters.to')}
                  size="small"
                  clearable
                  value={filter.dateTo ?? ''}
                  onChange={(value) => update({ dateTo: value || undefined })}
                />
              </>
            )}
            {activeDimensions.has('asOfDate') && (
              <DateField
                label={t('filters.asOf')}
                size="small"
                clearable
                value={filter.asOfDate ?? ''}
                onChange={(value) => update({ asOfDate: value || undefined })}
              />
            )}
            {activeDimensions.has('month') && (
              <MonthPicker
                label={t('filters.month')}
                clearable
                value={filter.month ?? ''}
                onChange={(value) => update({ month: value || undefined })}
              />
            )}
            {activeDimensions.has('account') && (
              <Select
                size="small"
                displayEmpty
                value={filter.accountId ?? ''}
                onChange={(e) => update({ accountId: e.target.value || undefined })}
                aria-label={t('filters.accountAria')}
                sx={SELECT_MIN_WIDTH_WIDE}
              >
                <MenuItem value="">{t('filters.allAccounts')}</MenuItem>
                {accounts?.map((a) => (
                  <MenuItem key={a.id} value={a.id}>
                    {a.name}
                  </MenuItem>
                ))}
              </Select>
            )}
            {activeDimensions.has('category') && (
              <Select
                size="small"
                displayEmpty
                value={filter.categoryId ?? ''}
                onChange={(e) => update({ categoryId: e.target.value || undefined })}
                aria-label={t('filters.categoryAria')}
                sx={SELECT_MIN_WIDTH_WIDE}
              >
                <MenuItem value="">{t('filters.allCategories')}</MenuItem>
                {categories?.map((c) => (
                  <MenuItem key={c.id} value={c.id}>
                    {translateSeedName('categories', c.name, t)}
                  </MenuItem>
                ))}
              </Select>
            )}
            {activeDimensions.has('vehicle') && (
              <Select
                size="small"
                displayEmpty
                value={filter.vehicleId ?? ''}
                onChange={(e) => update({ vehicleId: e.target.value || undefined })}
                aria-label={t('filters.vehicleAria')}
                sx={SELECT_MIN_WIDTH_WIDE}
              >
                <MenuItem value="">{t('filters.allVehicles')}</MenuItem>
                {vehicles?.map((v) => (
                  <MenuItem key={v.id} value={v.id}>
                    {v.name}
                  </MenuItem>
                ))}
              </Select>
            )}
            {activeDimensions.has('netWorthGranularity') && (
              <ToggleButtonGroup
                size="small"
                exclusive
                value={filter.netWorthGranularity ?? 'CHANGE_DATE'}
                aria-label={t('filters.netWorthGranularityAria')}
                onChange={(_e, next) => {
                  if (next) update({ netWorthGranularity: next })
                }}
              >
                <ToggleButton value="MONTH">{t('filters.monthlyOption')}</ToggleButton>
                <ToggleButton value="CHANGE_DATE">{t('filters.everyChangeOption')}</ToggleButton>
              </ToggleButtonGroup>
            )}
          </ResponsiveFilterBar>
        </Paper>
      )}

      <GenerateBar
        count={selected.length}
        fileName={expectedReportFileName(selected)}
        pending={downloadMutation.isPending}
        onGenerate={() => void handleGenerate()}
      >
        <ErrorAlert message={error} onDismiss={() => setError(null)} />
        {downloaded && (
          <Alert severity="success" sx={{ mb: 1 }}>
            {t('downloaded')}
          </Alert>
        )}
      </GenerateBar>
    </PageContainer>
  )
}
