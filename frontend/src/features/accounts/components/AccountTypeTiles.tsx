import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, SvgIcon, Typography } from '@mui/material'
import type { AccountType } from '../../../api/accounts/accounts'
import { translateKey, type QualifiedKey } from '../../../i18n/translate'
import { ACCOUNT_TYPES } from '../lib/accountTypes'

/** The short names of the tiles and their line icons (24 x 24). */
const TILES: Record<AccountType, { label: QualifiedKey; icon: string }> = {
  CHECKING: {
    label: 'accounts:typeTiles.checking',
    icon: 'M3 9l9-5 9 5M5 10v8M10 10v8M14 10v8M19 10v8M3 20h18',
  },
  SAVINGS: {
    label: 'accounts:typeTiles.savings',
    icon: 'M5 11a7 6 0 0 1 13-2h2v5h-2l-1 4h-3v-2h-4v2H7l-1-3a6 6 0 0 1-1-4zM14 8h.01',
  },
  CASH_WALLET: {
    label: 'accounts:typeTiles.cashWallet',
    icon: 'M3 7h18v10H3zM12 12h.01M6 10v4M18 10v4',
  },
  CREDIT_CARD: { label: 'accounts:typeTiles.creditCard', icon: 'M3 6h18v12H3zM3 10h18M7 15h4' },
  INVESTMENT: { label: 'accounts:typeTiles.investment', icon: 'M3 17l6-6 4 4 8-8M15 7h6v6' },
}

/** Over the whole tile and see-through, so the tile is the hit area of its radio. */
const RADIO_SX = {
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
  m: 0,
  opacity: 0,
  cursor: 'pointer',
} as const

const TILE_SX = {
  position: 'relative',
  display: 'grid',
  justifyItems: 'center',
  alignContent: 'start',
  gap: 0.75,
  py: 1.5,
  px: 0.5,
  textAlign: 'center',
  borderRadius: '12px',
  border: 1,
  borderColor: 'divider',
  color: 'text.secondary',
  '&:has(input:checked)': {
    borderColor: 'primary.main',
    boxShadow: (theme: { palette: { primary: { main: string } } }) =>
      `inset 0 0 0 1px ${theme.palette.primary.main}`,
    bgcolor: 'brandSoft',
    color: 'primary.main',
  },
  '&:has(input:focus-visible)': { outline: 2, outlineColor: 'primary.main', outlineOffset: 2 },
} as const

interface AccountTypeTilesProps {
  value: AccountType
  onChange: (type: AccountType) => void
}

/**
 * The account type as five tiles (F049), all visible at once since the type decides which fields
 * follow. Native radios, so the group is one tab stop and the arrow keys move the choice.
 */
export function AccountTypeTiles({ value, onChange }: AccountTypeTilesProps) {
  const { t } = useTranslation('accounts')
  const id = useId()
  return (
    <Box>
      <Typography
        id={`${id}-label`}
        variant="caption"
        component="p"
        sx={{ color: 'text.secondary', fontWeight: 600, mb: 0.75 }}
      >
        {t('typeTiles.label')}
        <span aria-hidden="true"> *</span>
      </Typography>
      <Box
        role="radiogroup"
        aria-labelledby={`${id}-label`}
        sx={{
          display: 'grid',
          gap: 1.25,
          gridTemplateColumns: { xs: 'repeat(3, minmax(0, 1fr))', sm: 'repeat(5, minmax(0, 1fr))' },
        }}
      >
        {ACCOUNT_TYPES.map((type) => (
          <Box key={type} component="label" sx={TILE_SX}>
            <Box
              component="input"
              type="radio"
              name={id}
              value={type}
              checked={value === type}
              onChange={() => onChange(type)}
              sx={RADIO_SX}
            />
            <SvgIcon aria-hidden>
              <path
                d={TILES[type].icon}
                fill="none"
                stroke="currentColor"
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </SvgIcon>
            <Typography component="span" sx={{ fontSize: 13, fontWeight: 600 }}>
              {translateKey(t, TILES[type].label)}
            </Typography>
          </Box>
        ))}
      </Box>
    </Box>
  )
}
