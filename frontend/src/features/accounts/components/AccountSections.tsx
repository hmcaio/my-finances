import { useId, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, Paper, Skeleton, Stack, Typography } from '@mui/material'
import type { Account, AccountGroupTotals } from '../../../api/accounts/accounts'
import { fadeInSx } from '../../../components/feedback/fadeIn'
import { LoadFailedNotice } from '../../../components/feedback/LoadFailedNotice'
import { VISUALLY_HIDDEN_SX } from '../../../components/layout/layoutSx'
import type { LoadState } from '../../../hooks/queryState'
import { useDelayedFlag } from '../../../hooks/useDelayedFlag'
import { HEADING_FONT } from '../../../theme'
import { formatMoney } from '../../../i18n/format'
import { useLocale } from '../../../providers/locale/useLocale'
import { ACCOUNT_GROUPS, accountGroupOf, type AccountGroup } from '../lib/accountTypes'

const GRID_SX = {
  listStyle: 'none',
  m: 0,
  p: 0,
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 260px), 1fr))',
  gap: 2,
} as const

interface AccountSectionsProps {
  accounts: Account[] | undefined
  totals: AccountGroupTotals | undefined
  state: LoadState
  onRetry: () => void
  /** Adds the Closed section. */
  showClosed: boolean
  renderCard: (account: Account) => ReactNode
}

/** The accounts as one section per group, closed ones apart and last (F045). */
export function AccountSections({
  accounts,
  totals,
  state,
  onRetry,
  showClosed,
  renderCard,
}: AccountSectionsProps) {
  const { t } = useTranslation(['accounts', 'common'])
  const { locale } = useLocale()
  const showSkeleton = useDelayedFlag(state.loading)

  if (state.loading) {
    return showSkeleton ? (
      <Box aria-busy="true">
        <Box component="span" sx={VISUALLY_HIDDEN_SX}>
          {t('common:loading')}
        </Box>
        <Box sx={GRID_SX}>
          {[0, 1, 2].map((card) => (
            <Skeleton key={card} variant="rounded" height={128} />
          ))}
        </Box>
      </Box>
    ) : null
  }
  if (state.loadError) {
    return (
      <Paper variant="outlined" sx={{ p: 2.5 }}>
        <LoadFailedNotice message={state.loadError} onRetry={onRetry} />
      </Paper>
    )
  }

  const open = (accounts ?? []).filter((a) => !a.closed)
  const closed = showClosed ? (accounts ?? []).filter((a) => a.closed) : []
  if (open.length === 0 && closed.length === 0) {
    return (
      <Paper variant="outlined" sx={{ p: 2.5 }}>
        <Typography align="center" sx={{ color: 'text.secondary' }}>
          {t('emptyList')}
        </Typography>
      </Paper>
    )
  }

  function total(group: AccountGroup): string | undefined {
    if (!totals) return undefined
    if (group === 'creditCards') {
      return t('card.owed', { amount: formatMoney(totals.creditCardsOwed, locale) })
    }
    const value = group === 'cashAndBank' ? totals.cashAndBank : totals.investments
    return formatMoney(value, locale)
  }

  return (
    <Stack sx={{ gap: 3, ...fadeInSx }}>
      {ACCOUNT_GROUPS.map((group) => {
        const members = open.filter((a) => accountGroupOf(a.type) === group)
        return members.length === 0 ? null : (
          <Section key={group} title={t(`groups.${group}`)} total={total(group)}>
            {members.map((account) => (
              <li key={account.id}>{renderCard(account)}</li>
            ))}
          </Section>
        )
      })}
      {closed.length > 0 && (
        <Section title={t('groups.closed')} muted>
          {closed.map((account) => (
            <li key={account.id}>{renderCard(account)}</li>
          ))}
        </Section>
      )}
    </Stack>
  )
}

function Section({
  title,
  total,
  muted,
  children,
}: {
  title: string
  total?: string
  muted?: boolean
  children: ReactNode
}) {
  const headingId = useId()
  const totalId = useId()
  return (
    <Box
      component="section"
      aria-labelledby={headingId}
      aria-describedby={total ? totalId : undefined}
    >
      <Stack direction="row" sx={{ alignItems: 'baseline', flexWrap: 'wrap', gap: 1.5, mb: 1.5 }}>
        <Typography
          id={headingId}
          component="h2"
          sx={{
            fontFamily: HEADING_FONT,
            fontSize: 18,
            fontWeight: 700,
            color: muted ? 'text.secondary' : 'text.primary',
          }}
        >
          {title}
        </Typography>
        {total && (
          <Typography variant="caption" id={totalId} sx={{ color: 'text.secondary' }}>
            {total}
          </Typography>
        )}
      </Stack>
      <Box component="ul" sx={GRID_SX}>
        {children}
      </Box>
    </Box>
  )
}
