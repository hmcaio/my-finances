import { describe, expect, it } from 'vitest'
import { offeredOrEmpty } from './selectValue'

describe('offeredOrEmpty', () => {
  const options = [{ id: 'a' }, { id: 'b' }]

  it('keeps an id the options offer', () => {
    expect(offeredOrEmpty(options, 'b')).toBe('b')
  })

  it('falls back to the placeholder for an id the options leave out', () => {
    expect(offeredOrEmpty(options, 'c')).toBe('')
  })

  it('falls back to the placeholder while the options have not loaded', () => {
    expect(offeredOrEmpty(undefined, 'a')).toBe('')
    expect(offeredOrEmpty([], 'a')).toBe('')
  })

  it('keeps the placeholder as the placeholder', () => {
    expect(offeredOrEmpty(options, '')).toBe('')
  })
})
