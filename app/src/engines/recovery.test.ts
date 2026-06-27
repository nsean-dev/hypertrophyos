import { describe, it, expect } from 'vitest'
import { decay, effectiveSetLoad, computeRecovery } from './recovery'
import { EXERCISES } from '../db/content'
import type { ExerciseSet } from '../types'

const HOUR = 3_600_000
const NOW = 1_700_000_000_000

// A chest-primary exercise (chest involvement 1.0) and bodyweight exercises.
const CHEST = EXERCISES.find((e) => e.muscles.some((m) => m.muscleGroupId === 1 && m.role === 'primary'))!
const PUSHUP = EXERCISES.find((e) => e.id === 'Pushups')!
const PULLUP = EXERCISES.find((e) => e.id === 'Pullups')!

function set(over: Partial<ExerciseSet> = {}): ExerciseSet {
  return {
    id: 's',
    workoutExerciseId: 'we1',
    setIndex: 0,
    reps: 8,
    weightKg: 80,
    durationS: null,
    distanceM: null,
    incline: null,
    resistance: null,
    isWarmup: false,
    note: null,
    multiplier: 1,
    rir: null,
    hitFailure: false,
    loggedAt: NOW - 24 * HOUR,
    ...over,
  }
}

describe('decay', () => {
  it('is 1 at dt=0 and 0.5 at one half-life', () => {
    expect(decay(0, 40)).toBe(1)
    expect(decay(40, 40)).toBeCloseTo(0.5, 5)
    expect(decay(80, 40)).toBeCloseTo(0.25, 5)
  })

  it('matches the spec worked-example factors', () => {
    expect(decay(24, 40)).toBeCloseTo(0.66, 2) // chest half-life
    expect(decay(24, 30)).toBeCloseTo(0.574, 3) // triceps half-life
  })
})

describe('effectiveSetLoad', () => {
  it('is reps x weight x multiplier for loaded sets', () => {
    expect(effectiveSetLoad(set({ reps: 8, weightKg: 80, multiplier: 1 }), CHEST.id, 80, 0.65)).toBe(640)
    expect(effectiveSetLoad(set({ reps: 10, weightKg: 20, multiplier: 2 }), CHEST.id, 80, 0.65)).toBe(400)
  })

  it('uses a bodyweight proxy for unloaded bodyweight exercises', () => {
    const load = effectiveSetLoad(set({ reps: 10, weightKg: null }), PUSHUP.id, 80, 0.65)
    expect(load).toBeCloseTo(10 * 80 * 0.65, 5) // 520
  })

  it('uses exercise-specific fractions and added load for weighted bodyweight exercises', () => {
    const load = effectiveSetLoad(set({ reps: 5, weightKg: 20 }), PULLUP.id, 80, 0.65)
    expect(load).toBe(5 * (80 + 20))
  })

  it('is 0 for sets with no reps (cardio/timed)', () => {
    expect(effectiveSetLoad(set({ reps: null, weightKg: null }), CHEST.id, 80, 0.65)).toBe(0)
  })
})

describe('computeRecovery', () => {
  const map = new Map([['we1', CHEST.id]])
  const opts = { now: NOW, bodyweightKg: 80, experience: 'intermediate' as const }

  it('matches the spec worked example: chest 3x8@80 reads ~37% recovered at 24h', () => {
    const sets = [0, 1, 2].map((i) => set({ id: `s${i}`, loggedAt: NOW - 24 * HOUR }))
    const states = computeRecovery(sets, map, opts)
    const chest = states.find((s) => s.muscleGroupId === 1)!
    // fatigue = 3 x 640 x decay(24,40) = 1267; capacity (intermediate default) = 2000
    // recovered = 100 x (1 - 1267/2000) ~= 37
    expect(chest.recoveredPct).toBe(37)
    expect(chest.lastTrainedAt).toBe(NOW - 24 * HOUR)
  })

  it('leaves untrained muscles fresh (100%, never trained)', () => {
    const sets = [0, 1, 2].map((i) => set({ id: `s${i}` }))
    const states = computeRecovery(sets, map, opts)
    const quads = states.find((s) => s.muscleGroupId === 9)! // not worked by a chest press
    expect(quads.recoveredPct).toBe(100)
    expect(quads.lastTrainedAt).toBeNull()
  })

  it('older work has recovered more than identical recent work', () => {
    const recent = computeRecovery([set({ loggedAt: NOW - 24 * HOUR })], map, opts)
    const old = computeRecovery([set({ loggedAt: NOW - 8 * 24 * HOUR })], map, opts)
    const recentChest = recent.find((s) => s.muscleGroupId === 1)!.recoveredPct
    const oldChest = old.find((s) => s.muscleGroupId === 1)!.recoveredPct
    expect(oldChest).toBeGreaterThan(recentChest)
  })

  it('returns a state for every one of the 14 muscle groups', () => {
    const states = computeRecovery([], map, opts)
    expect(states).toHaveLength(14)
    expect(states.every((s) => s.recoveredPct === 100)).toBe(true)
  })
})
