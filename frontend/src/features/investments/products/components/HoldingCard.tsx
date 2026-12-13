import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, Button, Chip, Paper, Stack, Typography } from '@mui/material'
import type { Account } from '../../../../api/accounts/accounts'
import type { InvestmentHolding } from '../../../../api/investments/products/investmentHoldings'
import { CARD_TITLE_SX, NEUTRAL_BUTTON } from '../../../../components/display/cardSx'
import { FIGURE_SX } from '../../../../components/display/figureSx'
import { InitialsAvatar } from '../../../../components/display/InitialsAvatar'
import { SnapshotChip } from '../../../../components/display/SnapshotChip'
import { toneSx } from '../../../../components/display/toneSx'
import { DetailMenu } from '../../../../components/layout/DetailHeader'
import { WRAP_ANYWHERE } from '../../../../components/layout/layoutSx'
import { formatMoney } from '../../../../i18n/format'
import { useLocale } from '../../../../providers/locale/useLocale'
import { initials } from '../../../../utils/initials'
import { accountTypeLabel } from '../../../accounts/lib/accountTypes'
import { OpeningPositionBlock } from './OpeningPositionBlock'

interface HoldingCardProps {
  holding: InvestmentHolding
  /** `undefined` until the accounts have loaded. */
  account: Account | undefined
  /** `undefined` for an account with no institution, or until they have loaded. */
  institution: string | undefined
  onTrade: (holding: InvestmentHolding, direction: 'buy' | 'sell') => void
  onEditNotes: (holding: InvestmentHolding) => void
  onClose: (holding: InvestmentHolding) => void
  onDelete: (holding: InvestmentHolding) => void
}

/**
 * One holding of a product (F022, F049): the account, its latest value and freshness, Buy / Sell
 * while it is open, its menu, the opening position and the notes.
 */
export function HoldingCard({
  holding,
  account,
  institution,
  onTrade,
  onEditNotes,
  onClose,
  onDelete,
}: HoldingCardProps) {
  const { t } = useTranslation(['investmentProducts', 'accounts', 'common'])
  const { locale } = useLocale()
  const headingId = useId()
  const name = account?.name ?? ''
  const canTrade = account !== undefined && !account.closed

  return (
    <Paper
      component="section"
      variant="outlined"
      aria-labelledby={headingId}
      sx={{ p: 2.5, minWidth: 0 }}
    >
      <Stack sx={{ gap: 1.5, alignItems: 'flex-start' }}>
        <Stack direction="row" sx={{ alignItems: 'center', gap: 1.25, alignSelf: 'stretch' }}>
          <InitialsAvatar text={initials(name)} tone={holding.closed ? 'grey' : 'violet'} />
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography id={headingId} component="h2" sx={{ ...CARD_TITLE_SX, ...WRAP_ANYWHERE }}>
              {name}
            </Typography>
            <Typography
              variant="caption"
              component="div"
              sx={{ color: 'text.secondary', ...WRAP_ANYWHERE }}
            >
              {[institution, account && accountTypeLabel(account.type, t)]
                .filter(Boolean)
                .join(' · ')}
            </Typography>
          </Box>
          <Chip
            size="small"
            label={
              holding.closed
                ? t('investmentProducts:detail.statusClosed')
                : t('investmentProducts:detail.statusOpen')
            }
            sx={toneSx(holding.closed ? 'grey' : 'teal')}
          />
          <DetailMenu
            plain
            label={t('investmentProducts:detail.actions', { name })}
            items={[
              {
                label: t('investmentProducts:detail.editNotesAction'),
                onClick: () => onEditNotes(holding),
              },
              {
                label: t('investmentProducts:detail.closeHoldingAction'),
                onClick: () => onClose(holding),
                disabled: holding.closed,
              },
              // Only a holding with no history can be deleted.
              ...(holding.hasHistory
                ? []
                : [
                    {
                      label: t('common:actions.delete'),
                      onClick: () => onDelete(holding),
                      danger: true,
                    },
                  ]),
            ]}
          />
        </Stack>

        <Typography sx={{ ...FIGURE_SX, fontSize: 26, ...WRAP_ANYWHERE }}>
          {holding.latestSnapshot ? formatMoney(holding.latestSnapshot.balance, locale) : '-'}
        </Typography>
        <SnapshotChip
          date={holding.latestSnapshot?.date ?? null}
          needsSnapshot={holding.needsSnapshot}
        />

        {!holding.closed && (
          <Stack direction="row" sx={{ gap: 1 }}>
            <Button
              variant="contained"
              disabled={!canTrade}
              onClick={() => onTrade(holding, 'buy')}
            >
              {t('investmentProducts:detail.buyButton')}
            </Button>
            <Button
              {...NEUTRAL_BUTTON}
              disabled={!canTrade}
              onClick={() => onTrade(holding, 'sell')}
            >
              {t('investmentProducts:detail.sellButton')}
            </Button>
          </Stack>
        )}

        <Box sx={{ alignSelf: 'stretch' }}>
          <OpeningPositionBlock holding={holding} />
        </Box>

        {holding.additionalNotes && (
          <Typography variant="caption" sx={{ color: 'text.secondary', ...WRAP_ANYWHERE }}>
            {t('investmentProducts:detail.notes', { notes: holding.additionalNotes })}
          </Typography>
        )}
      </Stack>
    </Paper>
  )
}
