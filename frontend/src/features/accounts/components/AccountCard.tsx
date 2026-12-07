import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link as RouterLink } from 'react-router-dom'
import { Box, Link as MuiLink, Paper, Stack, Typography } from '@mui/material'
import type { Account } from '../../../api/accounts/accounts'
import { InitialsAvatar } from '../../../components/display/InitialsAvatar'
import { WRAP_ANYWHERE } from '../../../components/layout/layoutSx'
import { formatDate, formatMoney } from '../../../i18n/format'
import { useLocale } from '../../../providers/locale/useLocale'
import { HEADING_FONT } from '../../../theme'
import { initials } from '../../../utils/initials'
import { ACCOUNT_TYPE_TONES, accountTypeLabel } from '../lib/accountTypes'

interface AccountCardProps {
  account: Account
  /** `undefined` for an account with no institution. */
  institution: string | undefined
  /** The account's menu. */
  actions: ReactNode
}

function monthOf(date: string, locale: Parameters<typeof formatDate>[1]): string {
  const [year, month, day] = date.split('-').map(Number)
  return formatDate(new Date(year, month - 1, day), locale, { month: 'short', year: 'numeric' })
}

/**
 * One account (F045): avatar, name, institution and type, balance, and its menu. The whole card
 * opens the account page: the name's link is stretched over it, with the menu above. A closed
 * account is muted on a dashed card; a credit card's balance is the amount owed.
 */
export function AccountCard({ account, institution, actions }: AccountCardProps) {
  const { t } = useTranslation('accounts')
  const { locale } = useLocale()
  const owed = account.type === 'CREDIT_CARD'
  const balance = formatMoney(account.balance, locale)
  const details = [
    institution,
    accountTypeLabel(account.type, t),
    account.closedDate && t('card.closedIn', { month: monthOf(account.closedDate, locale) }),
  ].filter(Boolean)

  return (
    <Paper
      variant="outlined"
      sx={{
        position: 'relative',
        p: 2.25,
        height: '100%',
        ...(account.closed && { bgcolor: 'transparent', borderStyle: 'dashed' }),
        '&:hover': { borderColor: 'primary.main' },
      }}
    >
      <Stack direction="row" sx={{ alignItems: 'center', gap: 1.5, minWidth: 0 }}>
        <InitialsAvatar
          text={initials(account.name)}
          tone={account.closed ? 'grey' : ACCOUNT_TYPE_TONES[account.type]}
          sx={{ width: 40, height: 40, borderRadius: '12px', fontSize: 14 }}
        />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <MuiLink
            component={RouterLink}
            to={`/accounts/${account.id}`}
            color="inherit"
            underline="none"
            sx={{
              display: 'block',
              fontSize: 15,
              fontWeight: 600,
              ...WRAP_ANYWHERE,
              '&::after': { content: '""', position: 'absolute', inset: 0 },
            }}
          >
            {account.name}
          </MuiLink>
          <Typography
            variant="caption"
            component="div"
            sx={{ color: 'text.secondary', ...WRAP_ANYWHERE }}
          >
            {details.join(' · ')}
          </Typography>
        </Box>
        <Box sx={{ position: 'relative', alignSelf: 'flex-start', mt: -0.75, mr: -1 }}>
          {actions}
        </Box>
      </Stack>
      <Typography
        component="div"
        sx={{
          mt: 2.25,
          fontFamily: HEADING_FONT,
          fontSize: 24,
          fontWeight: 800,
          letterSpacing: '-0.01em',
          color: account.closed ? 'text.secondary' : owed ? 'error.main' : 'text.primary',
          ...WRAP_ANYWHERE,
        }}
      >
        {owed ? t('card.owed', { amount: balance }) : balance}
      </Typography>
    </Paper>
  )
}
