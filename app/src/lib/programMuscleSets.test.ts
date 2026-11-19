import { describe, expect, it } from 'vitest'
import { plannedMuscleSets, weeklyProgramMuscleSets, type MuscleInvolvement } from './programMuscleSets'

const muscles: Record<string, MuscleInvolvement[]> = {
  bench: [{ muscleGroupId: 1, role: 'primary' }, { muscleGroupId: 3, role: 'secondary' }],
  pushdown: [{ muscleGroupId: 3, role: 'primary' }],
}
const lookup = (id: string) => muscles[id] ?? []

describe('plannedMuscleSets', () => {
  it('credits primary 1 and secondary 0.5 per planned set, skipping timed and unset slots', () => {
    const sets = plannedMuscleSets([
      { exerciseId: 'bench', targetSets: 3 },
      { exerciseId: 'pushdown', targetSets: 2 },
      { exerciseId: 'bench', targetSets: null },
      { exerciseId: 'bench', targetSets: 4, targetDurationS: 600 },
    ], lookup)
    expect(Object.fromEntries(sets)).toEqual({ 1: 3, 3: 3.5 })
  })
})

describe('weeklyProgramMuscleSets', () => {
  it('scales one pass of training days to the weekly workout count and ignores rest days', () => {
    const day = { isRestDay: false, sets: new Map([[1, 6]]) }
    const rest = { isRestDay: true, sets: new Map([[1, 99]]) }
    expect(Object.fromEntries(weeklyProgramMuscleSets([day, day, rest], 3)!)).toEqual({ 1: 18 })
    expect(weeklyProgramMuscleSets([rest], 3)).toBeNull()
  })
})
