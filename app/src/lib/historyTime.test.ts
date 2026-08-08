import { describe, expect, it } from 'vitest'
import { filterSetsAt, isWorkoutVisibleAt } from './historyTime'

describe('history time boundaries', () => {
  it('includes missing and exact-boundary workout timestamps', () => {
    expect(isWorkoutVisibleAt({ startedAt: null, completedAt: null }, 10)).toBe(true)
    expect(isWorkoutVisibleAt({ startedAt: 10, completedAt: 10 }, 10)).toBe(true)
  })

  it('rejects either future workout timestamp', () => {
    expect(isWorkoutVisibleAt({ startedAt: 11, completedAt: 10 }, 10)).toBe(false)
    expect(isWorkoutVisibleAt({ startedAt: 10, completedAt: 11 }, 10)).toBe(false)
  })

  it('filters future set rows while retaining the exact boundary', () => {
    const sets = [{ id: 'past', loggedAt: 9 }, { id: 'boundary', loggedAt: 10 }, { id: 'future', loggedAt: 11 }]
    expect(filterSetsAt(sets, 10)).toEqual(sets.slice(0, 2))
  })
})
