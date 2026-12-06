import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { IconButton, InputAdornment, MenuItem, Select, TextField } from '@mui/material'
import ClearIcon from '@mui/icons-material/Clear'
import type { Account } from '../../../api/accounts/accounts'
import type { Category } from '../../../api/categories/categories'
import type { PaymentMethod } from '../../../api/paymentMethods/paymentMethods'
import { MultiSelectFilter } from '../../../components/inputs/MultiSelectFilter'
import { PeriodControl } from '../../../components/inputs/PeriodControl'
import { SELECT_MIN_WIDTH } from '../../../components/layout/layoutSx'
import { ResponsiveFilterBar } from '../../../components/layout/ResponsiveFilterBar'
import { useDebouncedValue } from '../../../hooks/useDebouncedValue'
import { translateSeedName } from '../../../i18n/seedNames'
import {
  activeFilterCount,
  MAX_SEARCH_LENGTH,
  type LedgerTypeParam,
  type LedgerView,
} from '../lib/ledgerSearchParams'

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
 * The Ledger's period and filter controls (F037). The period row (`PeriodControl`) is always
 * visible, since stepping through months is the main interaction. The rest (type, account, category, payment method, search) sit in a
 * `ResponsiveFilterBar`, a "Filters" sheet below `sm`. Choosing the Transfer type clears and
 * disables category and payment method, because a transfer has neither (PRD S5.5). The search box
 * keeps its own text and writes it to the URL (`replace`, not `push`) once typing pauses.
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
    <>
      <PeriodControl value={view} onChange={onChange} />

      <ResponsiveFilterBar activeCount={activeFilterCount(view)} onClear={clearFilters}>
        <Select
          size="small"
          displayEmpty
          value={view.type}
          onChange={(e) => changeType(e.target.value)}
          aria-label={t('ledger:filters.typeAria')}
          sx={SELECT_MIN_WIDTH}
        >
          <MenuItem value="">{t('ledger:filters.allTypes')}</MenuItem>
          <MenuItem value="income">{t('ledger:type.income')}</MenuItem>
          <MenuItem value="expense">{t('ledger:type.expense')}</MenuItem>
          <MenuItem value="transfer">{t('ledger:type.transfer')}</MenuItem>
        </Select>
        <MultiSelectFilter
          options={accounts?.map((a) => ({ value: a.id, label: a.name }))}
          value={view.accountIds}
          onChange={(accountIds) => onChange({ accountIds })}
          aria-label={t('ledger:filters.accountAria')}
          allLabel={t('ledger:filters.allAccounts')}
          countLabel={(count) => t('ledger:filters.accountsSelected', { count })}
        />
        <MultiSelectFilter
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
        <TextField
          size="small"
          label={t('ledger:filters.searchLabel')}
          placeholder={t('ledger:filters.searchPlaceholder')}
          value={text}
          onChange={(e) => setText(e.target.value)}
          slotProps={{
            htmlInput: { maxLength: MAX_SEARCH_LENGTH },
            input: {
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
      </ResponsiveFilterBar>
    </>
  )
}
