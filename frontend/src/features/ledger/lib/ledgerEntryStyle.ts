import type { LedgerEntryType } from '../../../api/ledger/ledger'
import type { Locale } from '../../../providers/locale/useLocale'
import { formatMoney } from '../../../i18n/format'
import type { Tone } from '../../../theme'

/**
 * How a Ledger row looks (F037, F045): a tone, a colour and a sign, so colour is never the only
 * signal. Income is teal with `+`, expense rust with `−`, a transfer neutral with no sign: a
 * transfer's sign relative to an account would be wrong for a credit card (PRD S5.5), and its
 * `From → To` line already shows the direction. Colours are theme palette keys only.
 */
export interface LedgerEntryStyle {
  tone: Tone
  /** Palette path of the amount's colour. */
  color: 'primary.main' | 'error.main' | 'text.primary'
  sign: '+ ' | '− ' | ''
  /** Translation key of the accessible label, in the `ledger` namespace. */
  labelKey: 'type.income' | 'type.expense' | 'type.transfer'
}

const STYLES: Record<LedgerEntryType, LedgerEntryStyle> = {
  INCOME: { tone: 'teal', color: 'primary.main', sign: '+ ', labelKey: 'type.income' },
  EXPENSE: { tone: 'rust', color: 'error.main', sign: '− ', labelKey: 'type.expense' },
  TRANSFER: { tone: 'grey', color: 'text.primary', sign: '', labelKey: 'type.transfer' },
}

export function ledgerEntryStyle(type: LedgerEntryType): LedgerEntryStyle {
  return STYLES[type]
}

/** The amount as shown in a row: signed for income and expense, plain for a transfer. */
export function formatEntryAmount(type: LedgerEntryType, amount: number, locale: Locale): string {
  return `${STYLES[type].sign}${formatMoney(amount, locale)}`
}
