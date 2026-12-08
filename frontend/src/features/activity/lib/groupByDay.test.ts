import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AuditLogEntry } from '../../../api/auditLog/auditLog'
import { groupEntriesByLocalDay } from './groupByDay'

function entry(id: string, occurredAt: string): AuditLogEntry {
  return {
    id,
    occurredAt,
    entityType: 'CATEGORY',
    entityId: 'cat-1',
    entityLabel: 'Groceries',
    action: 'CREATE',
    origin: 'USER',
    changes: {},
    requestId: null,
  }
}

/** A later year, so the labels carry theirs. */
const TODAY = '2027-01-10'

describe('groupEntriesByLocalDay', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('groups consecutive same-day entries together, newest first', () => {
    const entries = [
      entry('a3', '2026-03-16T14:30:00Z'),
      entry('a2', '2026-03-16T12:00:00Z'),
      entry('a1', '2026-03-15T09:15:00Z'),
    ]

    const groups = groupEntriesByLocalDay(entries, 'en', TODAY)

    expect(groups).toHaveLength(2)
    expect(groups[0].entries.map((e) => e.id)).toEqual(['a3', 'a2'])
    expect(groups[1].entries.map((e) => e.id)).toEqual(['a1'])
  })

  it('labels each group with a human-readable date', () => {
    const groups = groupEntriesByLocalDay([entry('a1', '2026-03-16T14:30:00Z')], 'en', TODAY)

    expect(groups[0].label).toContain('2026')
    expect(groups[0].label).toContain('March')
  })

  it('names the weekday, and drops the year for a day of this year', () => {
    const at = [entry('a1', '2026-03-16T14:30:00Z')]

    expect(groupEntriesByLocalDay(at, 'en', '2026-12-06')[0].label).toBe('Monday, March 16')
    expect(groupEntriesByLocalDay(at, 'en', TODAY)[0].label).toBe('Monday, March 16, 2026')
  })

  it('labels each group in the active locale', () => {
    const groups = groupEntriesByLocalDay([entry('a1', '2026-03-16T14:30:00Z')], 'pt-BR', TODAY)

    expect(groups[0].label).toContain('2026')
    expect(groups[0].label).toContain('março')
  })

  it('groups an entry near UTC midnight onto the viewer local day, not the UTC day', () => {
    // Pinned to a non-UTC zone (tests default to America/Sao_Paulo per vite.config.ts; pinning
    // explicitly here, per the root CLAUDE.md's convention for a test whose correctness depends on
    // the zone) - 2026-03-16T02:00:00Z is 2026-03-15 23:00 in UTC-3, a full day earlier.
    vi.stubEnv('TZ', 'America/Sao_Paulo')

    const groups = groupEntriesByLocalDay([entry('a1', '2026-03-16T02:00:00Z')], 'en', TODAY)

    expect(groups[0].dateKey).toBe('2026-03-15')
  })

  it('returns no groups for an empty page', () => {
    expect(groupEntriesByLocalDay([], 'en', TODAY)).toEqual([])
  })
})
