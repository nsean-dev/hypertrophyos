import { describe, expect, it } from 'vitest'
import { listStarterPrograms } from './starterPrograms'
import { plannedMuscleSets, weeklyProgramMuscleSets } from './programMuscleSets'
import { getExercise } from '../db/content'
import { targetsFor } from '../engines/targets'
import { muscleName } from './muscleMap'

// Major muscles every starter must train meaningfully: chest, shoulders, triceps, upper back,
// biceps, quadriceps, hamstrings, glutes.
const MAJOR_MUSCLES = [1, 2, 3, 4, 7, 9, 10, 11]
const MIN_SHARE_OF_TARGET = 0.4
const MAX_SHARE_OF_TARGET = 1.5
// Equipment-free training has no beginner-appropriate direct shoulder or biceps movement
// (handstand push-ups are expert-level; inverted rows load the back only).
const EXEMPT: Record<string, number[]> = { 'bodyweight-base': [2, 7] }

describe('starter program weekly volume', () => {
  for (const program of listStarterPrograms()) {
    it(`${program.slug} trains every major muscle without overloading any`, () => {
      const weekly = weeklyProgramMuscleSets(
        program.days.map((day) => ({
          isRestDay: false,
          sets: plannedMuscleSets(day.exercises, (id) => getExercise(id)?.muscles ?? []),
        })),
        program.workoutsPerWeek,
      )!
      const targets = targetsFor(program.goal)
      const low = MAJOR_MUSCLES
        .filter((id) => !(EXEMPT[program.slug] ?? []).includes(id))
        .filter((id) => (weekly.get(id) ?? 0) < (targets.get(id) ?? 0) * MIN_SHARE_OF_TARGET)
        .map(muscleName)
      const high = [...weekly]
        .filter(([id, sets]) => sets > (targets.get(id) ?? Infinity) * MAX_SHARE_OF_TARGET)
        .map(([id]) => muscleName(id))
      expect({ low, high }).toEqual({ low: [], high: [] })
    })
  }

  it('keeps every starter resolvable against the bundled library', () => {
    expect(listStarterPrograms().map((program) => program.slug)).toEqual([
      'starter-full-body', 'bodyweight-base', 'upper-lower-base', 'push-pull-legs-base',
    ])
  })
})
