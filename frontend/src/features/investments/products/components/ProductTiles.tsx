import { useTranslation } from 'react-i18next'
import { Box, Skeleton } from '@mui/material'
import type { InvestmentHolding } from '../../../../api/investments/products/investmentHoldings'
import type { ValueSeriesPoint } from '../../../../api/investments/products/investmentValueSeries'
import { StatTile } from '../../../../components/display/StatTile'
import { formatDate, formatMoney, formatQuantity } from '../../../../i18n/format'
import { useLocale } from '../../../../providers/locale/useLocale'

interface ProductTilesProps {
  /** The current month of the product's value series; `undefined` until it has loaded. */
  point: ValueSeriesPoint | undefined
  holdings: InvestmentHolding[] | undefined
}

/** A product's headline figures, all from the backend: its series' latest point (F049). */
export function ProductTiles({ point, holdings }: ProductTilesProps) {
  const { t } = useTranslation('investmentProducts')
  const { locale } = useLocale()
  // ISO dates sort as text.
  const latest = (holdings ?? [])
    .flatMap((h) => (h.latestSnapshot ? [h.latestSnapshot.date] : []))
    .sort()
    .at(-1)
  const open = holdings?.filter((h) => !h.closed).length

  return (
    <Box
      sx={{
        display: 'grid',
        gap: 2,
        mb: 3,
        gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: 'repeat(3, minmax(0, 1fr))' },
      }}
    >
      {point === undefined ? (
        <Skeleton variant="rounded" height={108} sx={{ gridColumn: '1 / -1' }} />
      ) : (
        <>
          <StatTile
            hero
            label={t('detail.tiles.currentValue')}
            value={point.value === null ? '-' : formatMoney(point.value, locale)}
            note={
              latest
                ? t('detail.tiles.latestSnapshot', { date: formatDate(latest, locale) })
                : t('detail.tiles.noSnapshot')
            }
            sx={{ gridColumn: { xs: '1 / -1', sm: 'auto' } }}
          />
          <StatTile
            label={t('detail.tiles.contributed')}
            value={formatMoney(point.contributedToDate, locale)}
            note={t('detail.tiles.contributedNote')}
          />
          <StatTile
            label={t('detail.tiles.units')}
            value={point.units === null ? '-' : formatQuantity(point.units, locale)}
            note={open === undefined ? undefined : t('detail.tiles.inHoldings', { count: open })}
          />
        </>
      )}
    </Box>
  )
}
