import { useTranslation } from 'react-i18next'
import { Link as RouterLink } from 'react-router-dom'
import { Box, Button, Link as MuiLink, Skeleton, Stack, Typography } from '@mui/material'
import { useAccounts } from '../../api/accounts/accountsQueries'
import { InitialsAvatar } from '../../components/display/InitialsAvatar'
import { TitledCard } from '../../components/display/TitledCard'
import { fadeInSx } from '../../components/feedback/fadeIn'
import { LoadFailedNotice } from '../../components/feedback/LoadFailedNotice'
import { WRAP_ANYWHERE } from '../../components/layout/layoutSx'
import { useQueryState } from '../../hooks/queryState'
import { useDelayedFlag } from '../../hooks/useDelayedFlag'
import { formatMoney } from '../../i18n/format'
import { useLocale } from '../../providers/locale/useLocale'
import { initials } from '../../utils/initials'
import { ACCOUNT_TYPE_TONES, accountTypeLabel } from '../accounts/lib/accountTypes'

/**
 * Balances of every open account (F012 spec), one flat list, each linking to its detail page; a
 * credit card's figure is the amount owed, as on the accounts page. Fetches its own data.
 */
export function AccountBalancesWidget() {
  const { t } = useTranslation(['dashboard', 'accounts'])
  const { locale } = useLocale()
  const accountsQuery = useAccounts()
  const accounts = accountsQuery.data
  const { loading, loadError, reload } = useQueryState(accountsQuery)
  const showSkeleton = useDelayedFlag(loading)

  function body() {
    if (loadError) return <LoadFailedNotice message={loadError} onRetry={reload} />
    if (accounts === undefined) {
      return showSkeleton ? (
        <Box role="status" aria-label={t('dashboard:accountBalances.loadingAria')}>
          {[0, 1, 2].map((row) => (
            <Skeleton key={row} variant="text" sx={{ typography: 'body2' }} />
          ))}
        </Box>
      ) : null
    }
    if (accounts.length === 0) {
      return (
        <Typography sx={{ color: 'text.secondary' }}>
          {t('dashboard:accountBalances.emptyList')}
        </Typography>
      )
    }
    return (
      <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, ...fadeInSx }}>
        {accounts.map((account) => {
          const owed = account.type === 'CREDIT_CARD'
          return (
            <Stack
              component="li"
              direction="row"
              key={account.id}
              sx={{
                alignItems: 'center',
                gap: 1.5,
                py: 1.25,
                borderTop: 1,
                borderColor: 'divider',
                '&:first-of-type': { borderTop: 0, pt: 0 },
              }}
            >
              <InitialsAvatar
                text={initials(account.name)}
                tone={ACCOUNT_TYPE_TONES[account.type]}
              />
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <MuiLink
                  component={RouterLink}
                  to={`/accounts/${account.id}`}
                  underline="hover"
                  variant="body2"
                  sx={{
                    display: 'block',
                    color: 'text.primary',
                    fontWeight: 600,
                    ...WRAP_ANYWHERE,
                  }}
                >
                  {account.name}
                </MuiLink>
                <Typography variant="caption" component="div" sx={{ color: 'text.secondary' }}>
                  {accountTypeLabel(account.type, t)}
                </Typography>
              </Box>
              <Typography
                variant="body2"
                sx={{ fontWeight: 700, color: owed ? 'error.main' : 'text.primary' }}
              >
                {formatMoney(account.balance, locale)}
                {owed && t('dashboard:accountBalances.owedSuffix')}
              </Typography>
            </Stack>
          )
        })}
      </Box>
    )
  }

  return (
    <TitledCard
      title={t('dashboard:sections.accounts')}
      action={
        <Button component={RouterLink} to="/accounts" size="small">
          {t('dashboard:accountBalances.all')}
        </Button>
      }
    >
      {body()}
    </TitledCard>
  )
}
