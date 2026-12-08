import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { Button, Chip, Stack, Typography } from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import { useCategories } from '../../api/categories/categoriesQueries'
import { useVehicleFuelHistory, useVehicles } from '../../api/vehicles/vehiclesQueries'
import { NEUTRAL_BUTTON } from '../../components/display/cardSx'
import { FilterChipButton } from '../../components/display/FilterChipButton'
import { TitledCard } from '../../components/display/TitledCard'
import { toneSx } from '../../components/display/toneSx'
import { ErrorAlert } from '../../components/feedback/ErrorAlert'
import { LoadFailedNotice } from '../../components/feedback/LoadFailedNotice'
import { ResponsiveTable, type ResponsiveColumn } from '../../components/table/ResponsiveTable'
import { combineLoadState, useQueryState } from '../../hooks/queryState'
import { useLocale } from '../../providers/locale/useLocale'
import { formatDate, formatMoney, formatNumber } from '../../i18n/format'
import { fuelTypeLabel } from '../../utils/fuelType'
import type { Transaction } from '../../api/transactions/transactions'
import { FUEL_DATE_OPTIONS } from './fuelDate'
import { FuelStatsTiles } from './FuelStatsTiles'
import { FuelTrendsCard } from './FuelTrendsCard'
import { PageContainer } from '../../components/layout/PageContainer'
import { PageHeader } from '../../components/layout/PageHeader'

/**
 * Fuel page (F024, F046, PRD S6.11): vehicle chips, that vehicle's statistics tiles, its three
 * time series as tabs and its fill-ups, always scoped to one vehicle (ADR 0021: km-based ratios
 * are meaningless mixed across vehicles). "Add fill-up" hands off to the Ledger with the fuel
 * category pre-selected via navigation state.
 */
export function FuelPage() {
  const { t } = useTranslation('fuel')
  const { locale } = useLocale()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const [vehicleId, setVehicleId] = useState<string>('')

  const vehiclesQuery = useVehicles()
  const vehicles = vehiclesQuery.data
  const vehiclesState = useQueryState(vehiclesQuery, setError)
  const categoriesQuery = useCategories()
  const fuelCategory = categoriesQuery.data?.find((c) => c.fuelCategory)

  const selectedVehicleId = vehicleId || vehicles?.[0]?.id || null
  const historyQuery = useVehicleFuelHistory(selectedVehicleId)
  const history = historyQuery.data
  const historyState = useQueryState(historyQuery, setError)

  const tableState = combineLoadState(vehiclesState, historyState)

  const historyNewestFirst = useMemo(
    () =>
      history
        ? [...history].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
        : history,
    [history],
  )

  function addFuelTransaction() {
    navigate('/ledger', { state: { presetCategoryId: fuelCategory?.id } })
  }

  const columns: ResponsiveColumn<Transaction>[] = [
    {
      key: 'date',
      header: t('columns.date'),
      render: (tx) => formatDate(tx.date, locale, FUEL_DATE_OPTIONS),
      role: 'secondary',
    },
    {
      key: 'fuelType',
      header: t('columns.fuelType'),
      render: (tx) =>
        tx.fuelType && (
          <Chip
            size="small"
            label={fuelTypeLabel(tx.fuelType)}
            sx={toneSx(tx.fuelType.startsWith('ETANOL') ? 'gold' : 'teal')}
          />
        ),
      role: 'primary',
    },
    {
      key: 'liters',
      header: t('columns.liters'),
      align: 'right',
      render: (tx) => (tx.liters !== null ? formatNumber(tx.liters, locale, 3) : ''),
    },
    {
      key: 'pricePerLiter',
      header: t('columns.pricePerLiter'),
      align: 'right',
      render: (tx) => (tx.pricePerLiter !== null ? formatNumber(tx.pricePerLiter, locale, 3) : ''),
      tabletPriority: 'low',
    },
    {
      key: 'amount',
      header: t('columns.amount'),
      align: 'right',
      render: (tx) => formatMoney(tx.amount, locale),
    },
    {
      key: 'kmPerLiter',
      header: t('columns.kmPerLiter'),
      align: 'right',
      render: (tx) => (tx.kmPerLiter !== null ? formatNumber(tx.kmPerLiter, locale, 2) : '—'),
    },
    {
      key: 'amountPerKm',
      header: t('columns.amountPerKm'),
      align: 'right',
      render: (tx) => (tx.amountPerKm !== null ? formatMoney(tx.amountPerKm, locale) : '—'),
      tabletPriority: 'low',
    },
    {
      key: 'kmSinceLastFill',
      header: t('columns.kmSinceLastFill'),
      align: 'right',
      render: (tx) =>
        tx.kmSinceLastFill !== null ? formatNumber(tx.kmSinceLastFill, locale, 1) : '—',
      tabletPriority: 'low',
    },
    {
      key: 'odometer',
      header: t('columns.odometer'),
      align: 'right',
      render: (tx) => (tx.odometer !== null ? formatNumber(tx.odometer, locale, 1) : '—'),
      tabletPriority: 'low',
    },
  ]

  function retry() {
    setError(null)
    tableState.reload()
  }

  return (
    <PageContainer>
      <PageHeader title={t('title')} info={t('description')}>
        <Stack
          direction="row"
          sx={{ flexWrap: 'wrap', gap: 2, alignItems: 'center', justifyContent: 'flex-end' }}
        >
          {vehicles && vehicles.length > 0 && (
            <Stack
              direction="row"
              role="group"
              aria-label={t('vehicleAria')}
              sx={{ flexWrap: 'wrap', gap: 1 }}
            >
              {vehicles.map((vehicle) => (
                <FilterChipButton
                  key={vehicle.id}
                  selected={vehicle.id === selectedVehicleId}
                  onClick={() => setVehicleId(vehicle.id)}
                >
                  {vehicle.name}
                </FilterChipButton>
              ))}
            </Stack>
          )}
          <Button
            {...NEUTRAL_BUTTON}
            startIcon={<AddIcon />}
            onClick={addFuelTransaction}
            disabled={!fuelCategory}
          >
            {t('addFuelTransactionButton')}
          </Button>
        </Stack>
      </PageHeader>

      <ErrorAlert message={error} onDismiss={() => setError(null)} />

      {vehiclesState.loadError ? (
        <LoadFailedNotice message={vehiclesState.loadError} onRetry={retry} />
      ) : vehicles?.length === 0 ? (
        <Typography sx={{ color: 'text.secondary' }}>{t('emptyVehicles')}</Typography>
      ) : (
        <>
          <FuelStatsTiles vehicleId={selectedVehicleId} />

          {history && <FuelTrendsCard history={history} />}

          <TitledCard title={t('fillUpsTitle')}>
            <ResponsiveTable
              embedded
              aria-label={t('historyAria')}
              columns={columns}
              rows={historyNewestFirst}
              getRowKey={(tx) => tx.id}
              state={tableState}
              onRetry={retry}
              emptyMessage={t('emptyHistory')}
            />
          </TitledCard>
        </>
      )}
    </PageContainer>
  )
}
