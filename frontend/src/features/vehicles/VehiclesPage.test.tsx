import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import { renderWithQueryClient } from '../../test/utils/renderWithQueryClient'
import {
  seedCivicVehicle,
  seedCorollaVehicle,
  seedVehicles,
  vehicleCreateConflictHandler,
  vehicleDeleteConflictHandler,
} from '../../mocks/handlers/vehicles'
import { VEHICLE_NAME_MAX_LENGTH } from '../../api/vehicles/vehicles'
import { resolveErrorMessage } from '../../test/utils/errorMessages'
import { describeSettingsPageOnly } from '../../test/contracts/settingsPageContract'
import { VehiclesPage } from './VehiclesPage'

describeSettingsPageOnly('VehiclesPage', {
  page: <VehiclesPage />,
  seedRows: seedVehicles,
  renameTarget: seedCivicVehicle,
  deleteTarget: seedCorollaVehicle,
  newName: 'Fiesta',
  addButtonLabel: 'Add vehicle',
  conflict: {
    message: resolveErrorMessage('urn:my-finances:error:vehicle-in-use'),
    handler: vehicleDeleteConflictHandler,
  },
  duplicateName: {
    message: resolveErrorMessage('urn:my-finances:error:vehicle-name-already-exists'),
    handler: vehicleCreateConflictHandler,
  },
  maxLength: VEHICLE_NAME_MAX_LENGTH,
  loadStates: { url: '/api/vehicles', successBody: seedVehicles },
})

describe('VehiclesPage footnote', () => {
  it('says what the list is for below it, with no help button (F044)', () => {
    renderWithQueryClient(<VehiclesPage />)

    expect(
      screen.getByText(
        'Which car a fuel purchase belongs to - a plain label, not a valued asset (net worth is unaffected).',
      ),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'About this page' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading')).not.toBeInTheDocument()
  })
})
