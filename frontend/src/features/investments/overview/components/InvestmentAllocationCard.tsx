import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ToggleButton, ToggleButtonGroup } from '@mui/material'
import { SEGMENTED_SX } from '../../../../components/display/cardSx'
import { TitledCard } from '../../../../components/display/TitledCard'
import { InvestmentAccountAllocationChart } from './InvestmentAccountAllocationChart'
import { InvestmentAllocationChart } from './InvestmentAllocationChart'
import { InvestmentSubcategoryAllocationChart } from './InvestmentSubcategoryAllocationChart'

const CHARTS = {
  category: InvestmentAllocationChart,
  subcategory: InvestmentSubcategoryAllocationChart,
  account: InvestmentAccountAllocationChart,
} as const

type Grouping = keyof typeof CHARTS

/** One allocation donut at a time (F046): by category (with its drill-down), sub-category or
 * account. */
export function InvestmentAllocationCard() {
  const { t } = useTranslation('investments')
  const [grouping, setGrouping] = useState<Grouping>('category')
  const Chart = CHARTS[grouping]
  return (
    <TitledCard title={t('allocationCard.title')}>
      <ToggleButtonGroup
        size="small"
        exclusive
        value={grouping}
        aria-label={t('allocationCard.groupAria')}
        onChange={(_event, next: Grouping | null) => {
          if (next) setGrouping(next)
        }}
        sx={{ ...SEGMENTED_SX, mb: 2, flexWrap: 'wrap' }}
      >
        {(Object.keys(CHARTS) as Grouping[]).map((key) => (
          <ToggleButton key={key} value={key}>
            {t(`allocationCard.${key}`)}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      <Chart />
    </TitledCard>
  )
}
