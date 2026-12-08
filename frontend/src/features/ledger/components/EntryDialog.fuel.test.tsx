import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { server } from '../../../mocks/server'
import { seedCheckingAccount } from '../../../mocks/handlers/accounts'
import { seedCategories, seedFuelCategory } from '../../../mocks/handlers/categories'
import { seedDebitCardPaymentMethod } from '../../../mocks/handlers/paymentMethods'
import { seedCivicVehicle } from '../../../mocks/handlers/vehicles'
import { selectOption } from '../../../test/utils/testUtils'
import { restoreViewport, setViewportWidth, VIEWPORT } from '../../../test/utils/viewport'
import { renderDialog, recordCreates } from './EntryDialog.testSupport'

describe('EntryDialog', () => {
  beforeEach(() => setViewportWidth(VIEWPORT.desktop))
  afterEach(restoreViewport)

  describe('a fuel fill-up', () => {
    it('keeps category, vehicle and fuel type after Add and new, and clears liters, price, km and odometer', async () => {
      server.use(
        http.get('/api/categories', () => HttpResponse.json([...seedCategories, seedFuelCategory])),
      )
      const sent = recordCreates()
      const { user } = renderDialog({ presetCategoryId: seedFuelCategory.id })
      await screen.findByRole('combobox', { name: 'Vehicle' })
      await selectOption(user, 'Vehicle', seedCivicVehicle.name)
      await selectOption(user, 'Fuel Type', 'Gasolina')
      await user.type(screen.getByRole('spinbutton', { name: 'Amount' }), '200')
      await selectOption(user, 'Account', seedCheckingAccount.name)
      await selectOption(user, 'Payment Method', seedDebitCardPaymentMethod.name)
      await user.type(screen.getByRole('combobox', { name: 'Description' }), 'Fill-up')
      await user.type(screen.getByRole('spinbutton', { name: /^Liters/ }), '40')
      await user.type(screen.getByRole('spinbutton', { name: /^Price per Liter/ }), '5')
      await user.type(screen.getByRole('spinbutton', { name: 'Km Since Last Fill' }), '400')
      await user.type(screen.getByRole('spinbutton', { name: 'Odometer' }), '12000')

      await user.click(screen.getByRole('button', { name: 'Add and new' }))

      await waitFor(() => expect(sent).toHaveLength(1))
      await waitFor(() =>
        expect(screen.getByRole('spinbutton', { name: 'Odometer' })).toHaveValue(null),
      )
      expect(screen.getByRole('combobox', { name: 'Category' })).toHaveTextContent(
        seedFuelCategory.name,
      )
      expect(screen.getByRole('combobox', { name: 'Vehicle' })).toHaveTextContent(
        seedCivicVehicle.name,
      )
      expect(screen.getByRole('combobox', { name: 'Fuel Type' })).toHaveTextContent('Gasolina')
      for (const name of [/^Liters/, /^Price per Liter/, 'Km Since Last Fill', 'Amount']) {
        expect(screen.getByRole('spinbutton', { name })).toHaveValue(null)
      }
      expect(screen.getByRole('combobox', { name: 'Description' })).toHaveValue('')
      expect(screen.getByRole('spinbutton', { name: 'Amount' })).toHaveFocus()
    })
  })
})
