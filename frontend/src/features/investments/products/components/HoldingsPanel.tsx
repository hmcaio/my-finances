import { useTranslation } from 'react-i18next'
import { Box, Button, Skeleton, Stack, Typography } from '@mui/material'
import type { Account } from '../../../../api/accounts/accounts'
import type { InvestmentHolding } from '../../../../api/investments/products/investmentHoldings'
import { useInstitutions } from '../../../../api/institutions/institutionsQueries'
import { NEUTRAL_BUTTON } from '../../../../components/display/cardSx'
import { LoadFailedNotice } from '../../../../components/feedback/LoadFailedNotice'
import type { LoadState } from '../../../../hooks/queryState'
import { useDelayedFlag } from '../../../../hooks/useDelayedFlag'
import { translateSeedName } from '../../../../i18n/seedNames'
import { HoldingCard } from './HoldingCard'

interface HoldingsPanelProps {
  /** Open first, then closed. */
  holdings: InvestmentHolding[] | undefined
  accounts: Account[] | undefined
  state: LoadState
  addDisabled: boolean
  onAdd: () => void
  onTrade: (holding: InvestmentHolding, direction: 'buy' | 'sell') => void
  onEditNotes: (holding: InvestmentHolding) => void
  onClose: (holding: InvestmentHolding) => void
  onDelete: (holding: InvestmentHolding) => void
}

/** The product page's Holdings tab (F022, F049): one card per account the product is held in. */
export function HoldingsPanel({
  holdings,
  accounts,
  state,
  addDisabled,
  onAdd,
  ...cardActions
}: HoldingsPanelProps) {
  const { t } = useTranslation(['investmentProducts', 'common'])
  const institutions = useInstitutions().data
  const showSkeleton = useDelayedFlag(state.loading)

  function institutionName(id: string | undefined) {
    const institution = institutions?.find((i) => i.id === id)
    return institution && !institution.builtIn
      ? translateSeedName('institutions', institution.name, t)
      : undefined
  }

  return (
    <Box>
      <Stack
        direction="row"
        sx={{
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1.5,
          mb: 2,
        }}
      >
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('investmentProducts:detail.holdingsCaption')}
        </Typography>
        <Button {...NEUTRAL_BUTTON} disabled={addDisabled} onClick={onAdd}>
          {t('investmentProducts:detail.addHoldingAction')}
        </Button>
      </Stack>

      {state.loadError ? (
        <LoadFailedNotice message={state.loadError} onRetry={state.reload} />
      ) : !holdings ? (
        showSkeleton && <Skeleton variant="rounded" height={200} />
      ) : holdings.length === 0 ? (
        <Typography sx={{ color: 'text.secondary' }}>
          {t('investmentProducts:detail.emptyHoldings')}
        </Typography>
      ) : (
        <Box
          sx={{
            display: 'grid',
            gap: 2,
            alignItems: 'start',
            gridTemplateColumns: 'repeat(auto-fill, minmax(min(340px, 100%), 1fr))',
          }}
        >
          {holdings.map((holding) => {
            const account = accounts?.find((a) => a.id === holding.accountId)
            return (
              <HoldingCard
                key={holding.id}
                holding={holding}
                account={account}
                institution={institutionName(account?.institutionId)}
                {...cardActions}
              />
            )
          })}
        </Box>
      )}
    </Box>
  )
}
