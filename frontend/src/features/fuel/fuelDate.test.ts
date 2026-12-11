import { describe, expect, it } from 'vitest'
import { fuelAxisShape } from './fuelDate'

describe('fuelAxisShape', () => {
  it('leaves the year out of the axis while the history stays in one', () => {
    expect(fuelAxisShape(['2026-01-05', '2026-12-08'])).toBe('monthDay')
  })

  it('writes the full numeric date once the history spans two years', () => {
    expect(fuelAxisShape(['2025-12-30', '2026-01-05'])).toBe('numeric')
  })
})
