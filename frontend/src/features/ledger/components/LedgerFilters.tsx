import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, IconButton, InputAdornment, Stack, TextField } from '@mui/material'
import SearchIcon from '@mui/icons-material/Search'
import ClearIcon from '@mui/icons-material/Clear'
import type { Account } from '../../../api/accounts/accounts'
import type { Category } from '../../../api/categories/categories'
import type { PaymentMethod } from '../../../api/paymentMethods/paymentMethods'
import { MultiSelectFilter } from '../../../components/inputs/MultiSelectFilter'
import { useDebouncedValue } from '../../../hooks/useDebouncedValue'
import { translateSeedName } from '../../../i18n/seedNames'
import {
  activeFilterCount,
  MAX_SEARCH_LENGTH,
  type LedgerTypeParam,
  type LedgerView,
} from '../lib/ledgerSearchParams'

/** The type chips, in the order shown; `''` is "All". */
const TYPE_CHIPS = [
  ['', 'all'],
  ['expense', 'expense'],
  ['income', 'income'],
  ['transfer', 'transfer'],
] as const

/** How long typing must pause before the search text reaches the URL (and so the request). */
const SEARCH_DEBOUNCE_MS = 300

interface LedgerFiltersProps {
  view: LedgerView
  onChange: (patch: Partial<LedgerView>, options?: { replace?: boolean }) => void
  accounts: Account[] | undefined
  categories: Category[] | undefined
  paymentMethods: PaymentMethod[] | undefined
}

/**
 * The Ledger's filter row (F037, F045): search, the type chips, then the account, category and
 * payment method multi-selects as buttons. It wraps rather than collapsing on a phone, so the type
 * stays one tap away. Choosing the Transfer type clears and disables category and payment method,
 * because a transfer has neither (PRD S5.5). The search box keeps its own text and writes it to
 * the URL (`replace`, not `push`) once typing pauses. The period control sits in the page header.
 */
export function LedgerFilters({
  view,
  onChange,
  accounts,
  categories,
  paymentMethods,
}: LedgerFiltersProps) {
  const { t } = useTranslation(['ledger', 'common', 'transactions'])
  const isTransfer = view.type === 'transfer'

  // --- search text: local while typing, debounced into the URL ---------------------------------
  const [text, setText] = useState(view.q)
  const debounced = useDebouncedValue(text, SEARCH_DEBOUNCE_MS)
  const latest = useRef({ q: view.q, onChange })
  useEffect(() => {
    latest.current = { q: view.q, onChange }
  })
  useEffect(() => {
    // Only the debounced text changing may write; reading the rest through the ref keeps an
    // external change of `q` (Clear, back button) from being overwritten by a stale debounced value.
    if (debounced !== latest.current.q) latest.current.onChange({ q: debounced }, { replace: true })
  }, [debounced])
  // An external change of `q` (Clear filters, history navigation) updates the box; our own write
  // arrives as `q === debounced` and must not clobber text typed since.
  const [syncedQ, setSyncedQ] = useState(view.q)
  if (view.q !== syncedQ) {
    setSyncedQ(view.q)
    if (view.q !== debounced) setText(view.q)
  }

  function changeType(type: LedgerTypeParam) {
    onChange(type === 'transfer' ? { type, categoryIds: [], paymentMethodIds: [] } : { type })
  }

  function clearFilters() {
    setText('')
    onChange({ type: '', accountIds: [], categoryIds: [], paymentMethodIds: [], q: '' })
  }

  return (
    <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, alignItems: 'center', mb: 3 }}>
      <TextField
        size="small"
        placeholder={t('ledger:filters.searchPlaceholder')}
        value={text}
        onChange={(e) => setText(e.target.value)}
        sx={{ flex: '1 1 300px', minWidth: 0 }}
        slotProps={{
          htmlInput: {
            maxLength: MAX_SEARCH_LENGTH,
            'aria-label': t('ledger:filters.searchLabel'),
          },
          input: {
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon fontSize="small" />
              </InputAdornment>
            ),
            endAdornment: text ? (
              <InputAdornment position="end">
                <IconButton
                  size="small"
                  edge="end"
                  aria-label={t('ledger:filters.clearSearch')}
                  onClick={() => {
                    setText('')
                    onChange({ q: '' }, { replace: true })
                  }}
                >
                  <ClearIcon fontSize="small" />
                </IconButton>
              </InputAdornment>
            ) : undefined,
          },
        }}
      />
      <Stack
        direction="row"
        role="group"
        aria-label={t('ledger:filters.typeAria')}
        sx={{ flexWrap: 'wrap', gap: 1 }}
      >
        {TYPE_CHIPS.map(([type, key]) => {
          const selected = view.type === type
          return (
            <Button
              key={key}
              variant="outlined"
              color={selected ? 'primary' : 'inherit'}
              aria-pressed={selected}
              onClick={() => changeType(type)}
              sx={{
                borderRadius: 999,
                height: 34,
                minWidth: 0,
                px: 1.75,
                fontWeight: selected ? 600 : 500,
                bgcolor: selected ? 'brandSoft' : 'background.paper',
                borderColor: selected ? 'primary.main' : 'divider',
              }}
            >
              {t(`ledger:typeChips.${key}`)}
            </Button>
          )
        })}
      </Stack>
      <MultiSelectFilter
        buttonName={t('ledger:filters.accountName')}
        options={accounts?.map((a) => ({ value: a.id, label: a.name }))}
        value={view.accountIds}
        onChange={(accountIds) => onChange({ accountIds })}
        aria-label={t('ledger:filters.accountAria')}
        allLabel={t('ledger:filters.allAccounts')}
        countLabel={(count) => t('ledger:filters.accountsSelected', { count })}
      />
      <MultiSelectFilter
        buttonName={t('ledger:filters.categoryName')}
        disabled={isTransfer}
        options={categories?.map((c) => ({
          value: c.id,
          label: translateSeedName('categories', c.name, t),
        }))}
        value={view.categoryIds}
        onChange={(categoryIds) => onChange({ categoryIds })}
        aria-label={t('ledger:filters.categoryAria')}
        allLabel={t('ledger:filters.allCategories')}
        countLabel={(count) => t('ledger:filters.categoriesSelected', { count })}
      />
      <MultiSelectFilter
        buttonName={t('ledger:filters.paymentMethodName')}
        disabled={isTransfer}
        options={paymentMethods?.map((p) => ({
          value: p.id,
          label: translateSeedName('paymentMethods', p.name, t),
        }))}
        value={view.paymentMethodIds}
        onChange={(paymentMethodIds) => onChange({ paymentMethodIds })}
        aria-label={t('ledger:filters.paymentMethodAria')}
        allLabel={t('ledger:filters.allPaymentMethods')}
        countLabel={(count) => t('ledger:filters.paymentMethodsSelected', { count })}
      />
      {activeFilterCount(view) > 0 && (
        <Button onClick={clearFilters}>{t('common:filterBar.clearFilters')}</Button>
      )}
    </Stack>
  )
}
