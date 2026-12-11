import type { TFunction } from 'i18next'
import type { AccountType } from '../../../api/accounts/accounts'
import type { AuditEntityType } from '../../../api/auditLog/auditLog'
import type { FuelType } from '../../../api/transactions/transactions'
import {
  formatDate,
  formatMoney,
  formatMonth,
  formatNumber,
  formatQuantity,
  formatUnitPrice,
} from '../../../i18n/format'
import { translateSeedName } from '../../../i18n/seedNames'
import { translateKey, type QualifiedKey } from '../../../i18n/translate'
import type { Locale } from '../../../providers/locale/useLocale'
import { FUEL_TYPES, fuelTypeLabel } from '../../../utils/fuelType'
import { ACCOUNT_TYPES, accountTypeLabel } from '../../accounts/lib/accountTypes'
import { fieldFormat, type FieldFormat } from './fieldFormats'
import { fieldLabel } from './fieldLabels'

/** A reference field's value once the backend has resolved its label (see `AuditReferenceLabels`). */
interface ReferenceValue {
  id: string
  label: string | null
}

function isReferenceValue(value: unknown): value is ReferenceValue {
  return (
    typeof value === 'object' &&
    value !== null &&
    'id' in value &&
    'label' in value &&
    typeof (value as { id: unknown }).id === 'string'
  )
}

const ENUM_KEYS: Record<'categoryType' | 'goalStatus' | 'tradeSide', Map<string, QualifiedKey>> = {
  categoryType: new Map([
    ['EXPENSE', 'categories:typeExpense'],
    ['INCOME', 'categories:typeIncome'],
  ]),
  goalStatus: new Map([
    ['ACTIVE', 'goals:status.ACTIVE'],
    ['ACHIEVED', 'goals:status.ACHIEVED'],
    ['ARCHIVED', 'goals:status.ARCHIVED'],
  ]),
  tradeSide: new Map([
    ['BUY', 'transfers:form.buyOption'],
    ['SELL', 'transfers:form.sellOption'],
  ]),
}

/** The id of the entry's own aggregate, which means nothing to the user. */
const UNLISTED_FIELDS = new Set(['budgetId', 'planId'])

/** The changed fields an entry lists. */
export function listedFields(changes: Record<string, unknown>): string[] {
  return Object.keys(changes).filter((field) => !UNLISTED_FIELDS.has(field))
}

/** Which field of which entity a value belongs to. */
export interface DiffField {
  entityType: AuditEntityType
  field: string
}

function formatNumberAs(value: number, format: FieldFormat, locale: Locale): string | undefined {
  // At most two decimals, none on a whole percentage, as the goal and product pages show them.
  const percent = () => formatNumber(value, locale, Number.isInteger(value) ? 0 : 2)
  switch (format) {
    case 'money':
      return formatMoney(value, locale)
    case 'count':
      return formatNumber(value, locale, 0)
    case 'distance':
      return formatNumber(value, locale, 1)
    case 'fuelDecimal':
      return formatNumber(value, locale, 3)
    case 'quantity':
      return formatQuantity(value, locale)
    case 'unitPrice':
      return formatUnitPrice(value, locale)
    case 'rate':
      return percent()
    case 'share':
      return `${percent()}%`
    default:
      return undefined
  }
}

function formatStringAs(
  value: string,
  format: FieldFormat,
  locale: Locale,
  t: TFunction<'activity'>,
): string | undefined {
  switch (format) {
    case 'date':
      // A plain calendar date: formatted in UTC so no local time zone shifts it a day.
      return /^\d{4}-\d{2}-\d{2}$/.test(value)
        ? formatDate(value, locale, { dateStyle: 'long', timeZone: 'UTC' })
        : undefined
    case 'month':
      return /^\d{4}-\d{2}$/.test(value) ? formatMonth(value, locale) : undefined
    case 'accountType':
      return ACCOUNT_TYPES.includes(value as AccountType)
        ? accountTypeLabel(value as AccountType, t)
        : undefined
    case 'fuelType':
      return FUEL_TYPES.includes(value as FuelType)
        ? fuelTypeLabel(value as FuelType, t)
        : undefined
    case 'categoryType':
    case 'goalStatus':
    case 'tradeSide': {
      const key = ENUM_KEYS[format].get(value)
      return key && translateKey(t, key)
    }
    default:
      return undefined
  }
}

/** `value` in its field's format, or `undefined` when it does not have the shape that expects. */
function formatAs(
  value: unknown,
  format: FieldFormat,
  entityType: AuditEntityType,
  locale: Locale,
  t: TFunction<'activity'>,
): string | undefined {
  if (typeof value === 'number') return formatNumberAs(value, format, locale)
  if (typeof value === 'string') return formatStringAs(value, format, locale, t)
  if (typeof format !== 'object') return undefined
  if ('seed' in format) {
    if (!isReferenceValue(value) || !value.label) return undefined
    return translateSeedName(format.seed, value.label, t)
  }
  return Array.isArray(value) ? formatItems(value, format.items, entityType, locale, t) : undefined
}

/** One line per record, each as "Field: value · Field: value", unset fields left out. */
function formatItems(
  items: Record<string, unknown>[],
  formats: Record<string, FieldFormat | 'asStored'>,
  entityType: AuditEntityType,
  locale: Locale,
  t: TFunction<'activity'>,
): string {
  if (items.length === 0) return '—'
  const lines = items.map((item) => {
    const fields = new Set([...Object.keys(formats), ...Object.keys(item)])
    return [...fields]
      .filter((field) => item[field] !== null && item[field] !== undefined)
      .map((field) => {
        const format = formats[field]
        const formatted =
          format && format !== 'asStored'
            ? formatAs(item[field], format, entityType, locale, t)
            : undefined
        const text = formatted ?? formatByType(item[field], locale, t)
        return `${fieldLabel(entityType, field, t)}: ${text}`
      })
      .join(' · ')
  })
  return lines.join('\n')
}

/** The fallback for a field with no format of its own. */
function formatByType(value: unknown, locale: Locale, t: TFunction<'activity'>): string {
  if (typeof value === 'boolean') return value ? t('boolean.yes') : t('boolean.no')
  if (typeof value === 'number')
    return Number.isInteger(value) ? String(value) : formatNumber(value, locale, 2)
  if (isReferenceValue(value)) return value.label || value.id
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

/**
 * Renders a diff value in the format of its field (`fieldFormats.ts`). `null`/`undefined` is a
 * dash. Without a format: booleans as Yes/No, a resolved reference as its label (falling back to
 * the id when the backend had no label for it, e.g. an older audit row predating label
 * resolution), everything else as-is.
 */
export function formatDiffValue(
  value: unknown,
  locale: Locale,
  t: TFunction<'activity'>,
  at?: DiffField,
): string {
  if (value === null || value === undefined) return '—'
  const format = at && fieldFormat(at.entityType, at.field)
  const formatted = format ? formatAs(value, format, at.entityType, locale, t) : undefined
  return formatted ?? formatByType(value, locale, t)
}
