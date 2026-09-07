import { describe, expect, it } from 'vitest'
import type { ExerciseSet } from '../types'
import { findRecentPersonalRecords } from './recentPRs'

const NOW = 1_700_000_000_000
const DAY_MS = 86_400_000
const CUTOFF = NOW - 30 * DAY_MS

function set(partial: Partial<ExerciseSet> = {}): ExerciseSet {
  return {
    id: 'set',
    workoutExerciseId: 'slot',
    setIndex: 0,
    reps: 5,
    weightKg: 80,
    durationS: null,
    distanceM: null,
    incline: null,
    resistance: null,
    isWarmup: false,
    note: null,
    multiplier: 1,
    partialReps: null,
    rir: null,
    hitFailure: false,
    loggedAt: NOW,
    ...partial,
  }
}

describe('findRecentPersonalRecords', () => {
  it('uses older sets for the running record while filtering the displayed window', () => {
    const result = findRecentPersonalRecords(
      [
        set({ id: 'older-best', weightKg: 100, loggedAt: CUTOFF - DAY_MS }),
        set({ id: 'recent-lower', weightKg: 90, loggedAt: NOW - DAY_MS }),
      ],
      new Map([['slot', 'Barbell_Bench_Press_-_Medium_Grip']]),
      85,
      CUTOFF,
    )

    expect(result).toEqual([])
  })

  it('returns a recent record when it exceeds the older all-time best', () => {
    const result = findRecentPersonalRecords(
      [
        set({ id: 'older-best', weightKg: 80, loggedAt: CUTOFF - DAY_MS }),
        set({ id: 'recent-best', weightKg: 90, loggedAt: NOW - DAY_MS }),
      ],
      new Map([['slot', 'Barbell_Bench_Press_-_Medium_Grip']]),
      85,
      CUTOFF,
    )

    expect(result).toHaveLength(1)
    expect(result[0].set.id).toBe('recent-best')
    expect(result[0].est1RMKg).toBeCloseTo(105, 5)
  })

  it('excludes future rows from the running record at an explicit as-of boundary', () => {
    const result = findRecentPersonalRecords(
      [
        set({ id: 'older-best', weightKg: 80, loggedAt: NOW - 2 * DAY_MS }),
        set({ id: 'recent-best', weightKg: 90, loggedAt: NOW - DAY_MS }),
        set({ id: 'future-best', weightKg: 200, loggedAt: NOW + DAY_MS }),
      ],
      new Map([['slot', 'Barbell_Bench_Press_-_Medium_Grip']]),
      85,
      CUTOFF,
      3,
      undefined,
      NOW,
    )

    expect(result).toHaveLength(1)
    expect(result[0].set.id).toBe('recent-best')
  })

  it('uses the canonical bodyweight est-1RM instead of treating unloaded work as zero', () => {
    const result = findRecentPersonalRecords(
      [set({ id: 'pullup-pr', weightKg: null, reps: 5, loggedAt: NOW - DAY_MS })],
      new Map([['slot', 'Pullups']]),
      80,
      CUTOFF,
    )

    expect(result).toHaveLength(1)
    expect(result[0].est1RMKg).toBeCloseTo(80 * (1 + 5 / 30), 5)
  })

  it('excludes the cutoff boundary, warm-ups, unknown slots, and excess rows deterministically', () => {
    const result = findRecentPersonalRecords(
      [
        set({ id: 'boundary', loggedAt: CUTOFF }),
        set({ id: 'warmup', weightKg: 200, isWarmup: true, loggedAt: NOW - 4 * DAY_MS }),
        set({ id: 'bench-pr', workoutExerciseId: 'bench', weightKg: 90, loggedAt: NOW - 3 * DAY_MS }),
        set({ id: 'pullup-pr', workoutExerciseId: 'pullup', weightKg: null, loggedAt: NOW - 2 * DAY_MS }),
        set({ id: 'unknown', workoutExerciseId: 'unknown', weightKg: 200, loggedAt: NOW - DAY_MS }),
      ],
      new Map([
        ['slot', 'Barbell_Bench_Press_-_Medium_Grip'],
        ['bench', 'Barbell_Bench_Press_-_Medium_Grip'],
        ['pullup', 'Pullups'],
      ]),
      80,
      CUTOFF,
      1,
    )

    expect(result).toHaveLength(1)
    expect(result[0].set.id).toBe('pullup-pr')
  })

  it('rejects malformed boundaries and non-finite source rows', () => {
    const mapping = new Map([['slot', 'Barbell_Bench_Press_-_Medium_Grip']])
    const malformed = [
      set({ id: 'nan-time', loggedAt: Number.NaN }),
      set({ id: 'infinite-time', loggedAt: Number.POSITIVE_INFINITY }),
      set({ id: 'infinite-load', weightKg: Number.POSITIVE_INFINITY }),
      set({ id: 'infinite-reps', reps: Number.POSITIVE_INFINITY }),
    ]

    expect(findRecentPersonalRecords(malformed, mapping, 85, CUTOFF, 3, undefined, NOW)).toEqual([])
    expect(findRecentPersonalRecords([set()], mapping, 85, Number.NaN, 3, undefined, NOW)).toEqual([])
    expect(findRecentPersonalRecords([set()], mapping, 85, CUTOFF, 3, undefined, Number.NaN)).toEqual([])
  })
})
