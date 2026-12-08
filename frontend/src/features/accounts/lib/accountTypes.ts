import type { AccountType } from '../../../api/accounts/accounts'
import type { Tone } from '../../../theme'
import { translateKey, type QualifiedKey, type Translate } from '../../../i18n/translate'

/**
 * Translation-key lookup for every account type, shared by the account list, form and detail page
 * (F033/ADR 0027: was a plain `Record<AccountType, string>` of literal English labels before this
 * feature). `t` is the loosely typed `Translate` (`src/i18n/translate.ts`); the keys are checked
 * against the `en` resources by `QualifiedKey`.
 */
const ACCOUNT_TYPE_KEYS: Record<AccountType, QualifiedKey> = {
  CHECKING: 'accounts:accountTypes.checking',
  SAVINGS: 'accounts:accountTypes.savings',
  CASH_WALLET: 'accounts:accountTypes.cashWallet',
  CREDIT_CARD: 'accounts:accountTypes.creditCard',
  INVESTMENT: 'accounts:accountTypes.investment',
}

/** Every account type, for building a picker (`Object.keys` order matches the object above). */
export const ACCOUNT_TYPES: AccountType[] = [
  'CHECKING',
  'SAVINGS',
  'CASH_WALLET',
  'CREDIT_CARD',
  'INVESTMENT',
]

export function accountTypeLabel(type: AccountType, t: Translate): string {
  return translateKey(t, ACCOUNT_TYPE_KEYS[type])
}

/** The sections of the accounts page (glossary: Account group). Layout only: totals are the API's. */
export type AccountGroup = 'cashAndBank' | 'creditCards' | 'investmentAccounts'

export const ACCOUNT_GROUPS: AccountGroup[] = ['cashAndBank', 'creditCards', 'investmentAccounts']

const ACCOUNT_TYPE_GROUPS: Record<AccountType, AccountGroup> = {
  CHECKING: 'cashAndBank',
  SAVINGS: 'cashAndBank',
  CASH_WALLET: 'cashAndBank',
  CREDIT_CARD: 'creditCards',
  INVESTMENT: 'investmentAccounts',
}

export function accountGroupOf(type: AccountType): AccountGroup {
  return ACCOUNT_TYPE_GROUPS[type]
}

/** The tone of an account's avatar. */
export const ACCOUNT_TYPE_TONES: Record<AccountType, Tone> = {
  CHECKING: 'teal',
  SAVINGS: 'blue',
  CASH_WALLET: 'gold',
  CREDIT_CARD: 'rust',
  INVESTMENT: 'violet',
}
