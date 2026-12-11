import type { FuelType } from '../api/transactions/transactions'
import { translateKey, type QualifiedKey, type Translate } from '../i18n/translate'

/** Fixed fuel type set (F024 spec, ADR 0021) - no custom/user-editable fuel types. Shared by the
 * Transaction form's fuel type picker and the Fuel page's price-per-liter-by-type chart legend. */
export const FUEL_TYPES: FuelType[] = [
  'ETANOL',
  'ETANOL_ADITIVADO',
  'GASOLINA',
  'GASOLINA_ADITIVADA',
]

const FUEL_TYPE_KEYS: Record<NonNullable<FuelType>, QualifiedKey> = {
  ETANOL: 'common:fuelTypes.ETANOL',
  ETANOL_ADITIVADO: 'common:fuelTypes.ETANOL_ADITIVADO',
  GASOLINA: 'common:fuelTypes.GASOLINA',
  GASOLINA_ADITIVADA: 'common:fuelTypes.GASOLINA_ADITIVADA',
}

export function fuelTypeLabel(fuelType: FuelType | null | undefined, t: Translate): string {
  return fuelType ? translateKey(t, FUEL_TYPE_KEYS[fuelType]) : ''
}
