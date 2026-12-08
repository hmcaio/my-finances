import { describe, expect, it } from 'vitest'
import { initials } from './initials'

describe('initials', () => {
  it.each([
    ['Main Checking', 'MC'],
    ['Water bill', 'WB'],
    ['Groceries', 'GR'],
    ['Saúde', 'SA'],
    ['Gym & spa', 'GS'],
    ['X', 'X'],
    ['', ''],
  ])('%s -> %s', (name, expected) => {
    expect(initials(name)).toBe(expected)
  })
})
