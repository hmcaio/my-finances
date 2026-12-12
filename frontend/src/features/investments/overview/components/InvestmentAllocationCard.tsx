import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, ToggleButton, ToggleButtonGroup } from '@mui/material'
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
 * account. Each is its own component with its own first load, so the card holds the height of the
 * view it leaves until the next switch: what is below does not move up while the new one loads. */
export function InvestmentAllocationCard() {
  const { t } = useTranslation('investments')
  const [grouping, setGrouping] = useState<Grouping>('category')
  const chartRef = useRef<HTMLDivElement>(null)
  const [heldHeight, setHeldHeight] = useState(0)
  const Chart = CHARTS[grouping]
  return (
    <TitledCard title={t('allocationCard.title')}>
      <ToggleButtonGroup
        size="small"
        exclusive
        value={grouping}
        aria-label={t('allocationCard.groupAria')}
        onChange={(_event, next: Grouping | null) => {
          if (!next) return
          setHeldHeight(chartRef.current?.getBoundingClientRect().height ?? 0)
          setGrouping(next)
        }}
        sx={{ ...SEGMENTED_SX, mb: 2, flexWrap: 'wrap' }}
      >
        {(Object.keys(CHARTS) as Grouping[]).map((key) => (
          <ToggleButton key={key} value={key}>
            {t(`allocationCard.${key}`)}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      <Box sx={{ minHeight: heldHeight }}>
        <Box ref={chartRef}>
          <Chart />
        </Box>
      </Box>
    </TitledCard>
  )
}
