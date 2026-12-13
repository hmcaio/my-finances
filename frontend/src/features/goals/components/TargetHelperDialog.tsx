import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, Skeleton, Tab, Tabs, TextField, Typography } from '@mui/material'
import { useEmergencyFundSuggestion } from '../../../api/goals/goalsQueries'
import { FIGURE_SX, OVERLINE_SX } from '../../../components/display/figureSx'
import { FormDialog } from '../../../components/feedback/FormDialog'
import { useDelayedFlag } from '../../../hooks/useDelayedFlag'
import { formatMoney } from '../../../i18n/format'
import { useLocale } from '../../../providers/locale/useLocale'
import { retirementTarget } from '../lib/retirementTarget'

const MODES = ['emergencyFund', 'retirement'] as const
type Mode = (typeof MODES)[number]

const MIN_MONTHS = 1
const MAX_MONTHS = 120

export interface TargetHelperDialogProps {
  open: boolean
  /** Receives the suggested target; the caller fills its field and closes the dialog. */
  onApply: (target: number) => void
  onClose: () => void
}

/**
 * "Suggest a target" (PRD S6.17, F039): two helpers that only compute a number to put in the
 * target field, and store nothing. *Emergency fund* = N months (default 6) x the average monthly
 * expense of the last 12 full months, read from the backend; *retirement* = desired monthly income
 * x 12 / the withdrawal rate (default 4% a year), plain arithmetic done here.
 */
export function TargetHelperDialog({ open, onApply, onClose }: TargetHelperDialogProps) {
  const { t } = useTranslation(['goals', 'common'])
  const { locale } = useLocale()
  const id = useId()
  const [mode, setMode] = useState<Mode>('emergencyFund')
  const [monthsText, setMonthsText] = useState('6')
  const [incomeText, setIncomeText] = useState('')
  const [rateText, setRateText] = useState('4')
  // A tab switch remounts the fields and must leave focus on the tab: autofocus on opening only.
  const [tabPicked, setTabPicked] = useState(false)
  if (!open && tabPicked) setTabPicked(false)

  const months = Number(monthsText)
  const monthsValid =
    monthsText !== '' && Number.isInteger(months) && months >= MIN_MONTHS && months <= MAX_MONTHS
  const suggestionQuery = useEmergencyFundSuggestion(
    monthsValid ? months : MIN_MONTHS,
    open && mode === 'emergencyFund' && monthsValid,
  )
  const suggestion = monthsValid ? suggestionQuery.data : undefined
  const showSkeleton = useDelayedFlag(monthsValid && suggestionQuery.isPending && open)

  const retirement =
    incomeText === '' || rateText === ''
      ? null
      : retirementTarget(Number(incomeText), Number(rateText))

  const emergencyTarget =
    suggestion && suggestion.monthsAveraged > 0 ? suggestion.suggestedTarget : null
  const target = mode === 'emergencyFund' ? emergencyTarget : retirement
  const hint = (
    <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
      {t('goals:targetHelper.hint')}
    </Typography>
  )

  return (
    <FormDialog
      open={open}
      title={t('goals:targetHelper.title')}
      onClose={onClose}
      onSubmit={() => target !== null && onApply(target)}
      canSubmit={target !== null}
      busy={false}
      submitLabel={t('goals:targetHelper.apply')}
      error={null}
      onDismissError={() => {}}
    >
      <Tabs
        value={mode}
        variant="fullWidth"
        aria-label={t('goals:targetHelper.mode')}
        onChange={(_event, next: Mode) => {
          setMode(next)
          setTabPicked(true)
        }}
        sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}
      >
        {MODES.map((value) => (
          <Tab
            key={value}
            value={value}
            id={`${id}-tab-${value}`}
            aria-controls={`${id}-panel`}
            label={t(`goals:targetHelper.${value}`)}
          />
        ))}
      </Tabs>

      <Box
        role="tabpanel"
        id={`${id}-panel`}
        aria-labelledby={`${id}-tab-${mode}`}
        sx={{ display: 'grid', gap: 2 }}
      >
        {mode === 'emergencyFund' ? (
          <>
            <TextField
              label={t('goals:targetHelper.months')}
              type="number"
              required
              autoFocus={!tabPicked}
              value={monthsText}
              onChange={(e) => setMonthsText(e.target.value)}
              slotProps={{ htmlInput: { min: MIN_MONTHS, max: MAX_MONTHS, step: 1 } }}
            />
            {showSkeleton && <Skeleton variant="text" width="70%" />}
            {monthsValid && suggestionQuery.isError && (
              <Typography color="error">{t('goals:targetHelper.loadFailed')}</Typography>
            )}
            {suggestion && suggestion.monthsAveraged === 0 && (
              <Typography sx={{ color: 'text.secondary' }}>
                {t('goals:targetHelper.noExpenses')}
              </Typography>
            )}
            {suggestion && suggestion.monthsAveraged > 0 && (
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                {t('goals:targetHelper.averageExpense', {
                  months: suggestion.monthsAveraged,
                  amount: formatMoney(suggestion.averageMonthlyExpense, locale),
                })}
              </Typography>
            )}
          </>
        ) : (
          <>
            <TextField
              label={t('goals:targetHelper.monthlyIncome')}
              type="number"
              required
              autoFocus={!tabPicked}
              value={incomeText}
              onChange={(e) => setIncomeText(e.target.value)}
              slotProps={{ htmlInput: { min: 0, step: '0.01' } }}
            />
            <TextField
              label={t('goals:targetHelper.withdrawalRate')}
              type="number"
              required
              value={rateText}
              onChange={(e) => setRateText(e.target.value)}
              slotProps={{ htmlInput: { min: 0, step: '0.1' } }}
            />
          </>
        )}
        {target !== null && (
          <Box
            role="status"
            aria-label={t('goals:targetHelper.result')}
            sx={{ p: 2, borderRadius: '12px', bgcolor: 'brandSoft' }}
          >
            <Typography sx={{ ...OVERLINE_SX, color: 'primary.main' }}>
              {t('goals:targetHelper.result')}
            </Typography>
            <Typography sx={{ ...FIGURE_SX, fontSize: 28, color: 'primary.main' }}>
              {formatMoney(target, locale)}
            </Typography>
            {hint}
          </Box>
        )}
        {target === null && hint}
      </Box>
    </FormDialog>
  )
}
