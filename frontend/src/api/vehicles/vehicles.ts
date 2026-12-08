import { apiClient } from '../core/client'
import { unwrap } from '../core/apiError'
import type { components } from '../generated/schema'
import type { FuelType, Transaction } from '../transactions/transactions'

/** A Vehicle as returned by the API (PRD S5.11, F024 spec). Flat taxonomy, name only. */
export interface Vehicle {
  id: string
  name: string
}

export type CreateVehicleRequest = components['schemas']['CreateVehicleRequest']
export type UpdateVehicleRequest = components['schemas']['UpdateVehicleRequest']

/** Matches the backend's `TextFieldConstraints.MAX_NAME_LENGTH`, so inputs can cap what is typed. */
export const VEHICLE_NAME_MAX_LENGTH = 100

/** Fetches every vehicle. Used as a dropdown-options source by the Transaction form and the
 * Fuel page's vehicle selector (F024 spec). */
export async function getVehicles(): Promise<Vehicle[]> {
  return unwrap(apiClient.get<Vehicle[]>('/vehicles'))
}

export async function createVehicle(request: CreateVehicleRequest): Promise<Vehicle> {
  return unwrap(apiClient.post<Vehicle>('/vehicles', request))
}

export async function renameVehicle(id: string, request: UpdateVehicleRequest): Promise<Vehicle> {
  return unwrap(apiClient.patch<Vehicle>(`/vehicles/${id}`, request))
}

/** Deletes a vehicle; a `409` means a fuel transaction still uses it (F031/ADR 0026:
 * `VehicleInUseException`, see `PROBLEM_TYPE_MESSAGES` in `apiError.ts`). */
export async function deleteVehicle(id: string): Promise<void> {
  await unwrap(apiClient.delete<void>(`/vehicles/${id}`))
}

/** Optional date bounds for {@link getVehicleFuelHistory}; either or both may be omitted
 * (unbounded on that side). */
export interface FuelHistoryFilter {
  from?: string
  to?: string
}

/**
 * Fuel-purchase history for one vehicle, with fuel details and computed ratios, ordered by date -
 * backs the Fuel page's list and charts (F024 spec).
 */
export async function getVehicleFuelHistory(
  vehicleId: string,
  filter: FuelHistoryFilter = {},
): Promise<Transaction[]> {
  return unwrap(
    apiClient.get<Transaction[]>(`/vehicles/${vehicleId}/fuel-history`, { params: filter }),
  )
}

/** A vehicle's fuel statistics (F046). A figure with no data behind it is `null`, never 0. */
export interface FuelStats {
  avgKmPerLiterLast3Fills: number | null
  spendPerKmLast90Days: number | null
  lastFill: { date: string; fuelType: FuelType; pricePerLiter: number } | null
  spentThisYear: number
  fillUpsThisYear: number
}

export async function getFuelStats(vehicleId: string): Promise<FuelStats> {
  return unwrap(apiClient.get<FuelStats>(`/vehicles/${vehicleId}/fuel-stats`))
}
