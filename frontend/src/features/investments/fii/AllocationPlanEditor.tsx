import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, Button, Stack, TextField, Typography } from '@mui/material'
import {
  useCurrentAllocationPlan,
  useSetAllocationPlan,
} from '../../../api/investments/fii/allocationPlanQueries'
import type { InvestmentProduct } from '../../../api/investments/products/investmentProducts'
import { ErrorAlert } from '../../../components/feedback/ErrorAlert'
import { MonthPicker } from '../../../components/inputs/MonthPicker'
import { CARD_TITLE_SX } from '../../../components/display/cardSx'
import { useLocale } from '../../../providers/locale/useLocale'
import { useAction } from '../../../hooks/useAction'
import { formatNumber } from '../../../i18n/format'
import { currentMonth } from '../../../utils/localDate'

interface AllocationPlanEditorProps {
  /** Every product classified under the "REITs (FIIs)" sub-category. */
  fiiProducts: InvestmentProduct[]
}

/**
 * The target allocation-plan editor (F026 spec, ADR 0023): a percentage input per FII product,
 * a live running total, and a month to apply it from - editing the current month twice replaces
 * the same version (same-month correction), editing a future month creates a new one. Submit is
 * disabled unless the entries sum to exactly 100, so the planned shares always add up to
 * the whole once saved.
 */
export function AllocationPlanEditor({ fiiProducts }: AllocationPlanEditorProps) {
  const { t } = useTranslation('fii')
  const { locale } = useLocale()
  const [error, setError] = useState<string | null>(null)
  const currentPlanQuery = useCurrentAllocationPlan()
  const setAllocation = useSetAllocationPlan()

  const [effectiveFrom, setEffectiveFrom] = useState(currentMonth())
  // Only the entries the user has actually touched - the current effective version's own values
  // (below) are the displayed default for everything else, so there is nothing to sync via an
  // effect (React's "you might not need an effect": derive during render instead).
  const [edited, setEdited] = useState<Record<string, string>>({})
  const saveAction = useAction(setError)
  const [saved, setSaved] = useState(false)

  const defaults = useMemo(() => {
    const map: Record<string, string> = {}
    for (const entry of currentPlanQuery.data?.entries ?? []) {
      map[entry.investmentProductId] = String(entry.targetPercentage)
    }
    return map
  }, [currentPlanQuery.data])

  function valueOf(productId: string): string {
    return edited[productId] ?? defaults[productId] ?? ''
  }

  const total = fiiProducts.reduce((sum, p) => sum + (Number(valueOf(p.id)) || 0), 0)
  const roundedTotal = Math.round(total * 100) / 100

  function setPercentage(productId: string, value: string) {
    setSaved(false)
    setEdited((prev) => ({ ...prev, [productId]: value }))
  }

  async function handleSave() {
    setSaved(false)
    const entries = fiiProducts
      .map((p) => ({ investmentProductId: p.id, targetPercentage: Number(valueOf(p.id)) || 0 }))
      .filter((e) => e.targetPercentage > 0)
    const ok = await saveAction.run(() => setAllocation.mutateAsync({ entries, effectiveFrom }))
    if (ok) setSaved(true)
  }

  const sumIsValid = roundedTotal === 100

  return (
    <Box>
      <Typography component="h2" sx={{ ...CARD_TITLE_SX, mb: 1 }}>
        {t('allocationPlan.title')}
      </Typography>
      <Typography variant="body2" sx={{ mb: 2, color: 'text.secondary' }}>
        {t('allocationPlan.description')}
      </Typography>

      <ErrorAlert message={error} onDismiss={() => setError(null)} />

      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 2, mb: 2 }}>
        <MonthPicker
          label={t('allocationPlan.effectiveFromLabel')}
          value={effectiveFrom}
          onChange={(v) => {
            setEffectiveFrom(v)
            setSaved(false)
          }}
        />
      </Stack>

      {fiiProducts.length === 0 ? (
        <Typography sx={{ color: 'text.secondary' }}>
          {t('allocationPlan.emptyProducts')}
        </Typography>
      ) : (
        <Stack sx={{ gap: 1.5, mb: 2 }}>
          {fiiProducts.map((product) => (
            <Stack key={product.id} direction="row" sx={{ alignItems: 'center', gap: 2 }}>
              <Typography sx={{ minWidth: 140 }}>{product.ticker ?? product.name}</Typography>
              <TextField
                size="small"
                type="number"
                label={t('allocationPlan.targetPercentLabel')}
                value={valueOf(product.id)}
                onChange={(e) => setPercentage(product.id, e.target.value)}
                slotProps={{ htmlInput: { min: 0, max: 100, step: '0.01' } }}
                sx={{ width: 140 }}
              />
            </Stack>
          ))}
        </Stack>
      )}

      <Typography sx={{ color: sumIsValid ? 'success.main' : 'error.main', mb: 2 }}>
        {t('allocationPlan.totalLabel', { total: formatNumber(roundedTotal, locale, 2) })}{' '}
        {sumIsValid ? '' : t('allocationPlan.mustSumTo100')}
      </Typography>

      <Stack direction="row" sx={{ alignItems: 'center', gap: 2 }}>
        <Button
          variant="contained"
          disabled={saveAction.pending || !sumIsValid || fiiProducts.length === 0}
          onClick={() => void handleSave()}
        >
          {t('allocationPlan.saveButton')}
        </Button>
        {saved && (
          <Typography sx={{ color: 'success.main' }}>{t('allocationPlan.savedMessage')}</Typography>
        )}
      </Stack>
    </Box>
  )
}
