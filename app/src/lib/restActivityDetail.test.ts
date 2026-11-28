import { describe, expect, it } from 'vitest'
import { restActivityDetail } from './restActivityDetail'

const exercises = [
  { id: 'a', name: 'Bench Press', targetSets: 3 },
  { id: 'b', name: 'Seated Cable Rows', targetSets: 2 },
  { id: 'c', name: 'Plank', targetSets: null },
]
const set = (workoutExerciseId: string, loggedAt: number, isWarmup = false) => ({ workoutExerciseId, loggedAt, isWarmup })

describe('restActivityDetail', () => {
  it('is empty before any working set and ignores warm-ups', () => {
    expect(restActivityDetail(exercises, [])).toBe('')
    expect(restActivityDetail(exercises, [set('a', 1, true)])).toBe('')
  })

  it('names the next set of the same exercise while planned sets remain', () => {
    expect(restActivityDetail(exercises, [set('a', 1, true), set('a', 2), set('a', 3)])).toBe('Next: Bench Press, set 3 of 3')
  })

  it('moves to the next exercise with sets left, then back to anything skipped', () => {
    const benchDone = [set('a', 1), set('a', 2), set('a', 3)]
    expect(restActivityDetail(exercises, benchDone)).toBe('Next: Seated Cable Rows')
    const rowsDone = [...benchDone, set('b', 4), set('b', 5), set('c', 6)]
    expect(restActivityDetail(exercises, rowsDone)).toBe('All sets logged')
    // Plank (no planned count) logged first; bench still untouched comes next in order.
    expect(restActivityDetail(exercises, [set('c', 1)])).toBe('Next: Bench Press')
  })
})
