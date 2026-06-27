import { describe, it, expect } from 'vitest'
import { generateWorkout, setBudget, pickDay, GENERATOR_CONFIG, type GeneratorInput } from './generator'
import { getExercise } from '../db/content'
import type { MuscleRecoveryState, PlanConfig } from '../types'

const PLAN: PlanConfig = {
  id: 'singleton',
  workoutsPerWeek: 4,
  sessionDurationMin: 45,
  experience: 'intermediate',
  trainingSplit: 'push_pull_legs',
  goal: 'build_muscle',
  exerciseVariability: 'balanced',
  focusExercisesEnabled: true,
  warmupSetsEnabled: true,
  circuitsSupersetsEnabled: false,
  equipment: [],
  bodyweightOnly: false,
}

const freshRecovery = (): MuscleRecoveryState[] =>
  Array.from({ length: 14 }, (_, i) => ({
    muscleGroupId: i + 1,
    fatigue: 0,
    recoveredPct: 100,
    lastTrainedAt: null,
  }))

const input = (over: Partial<GeneratorInput> = {}): GeneratorInput => ({
  plan: PLAN,
  recovery: freshRecovery(),
  bodyweightKg: 80,
  lastWeightByExercise: new Map(),
  recentExerciseIds: new Set<string>(),
  ...over,
})

describe('generator', () => {
  it('setBudget: 45min intermediate -> 16 working sets', () => {
    expect(setBudget(PLAN, GENERATOR_CONFIG)).toBe(16) // floor(45*60*0.8 / (40+90))
  })

  it('pickDay chooses the freshest split day', () => {
    const rec = freshRecovery()
    for (const id of [9, 10, 11, 12, 13, 14]) rec.find((s) => s.muscleGroupId === id)!.recoveredPct = 20
    expect(['push', 'pull']).toContain(pickDay(PLAN, rec))
  })

  it('builds a push day with a single focus compound first', () => {
    const gen = generateWorkout(input({ day: 'push' }))
    expect(gen.day).toBe('push')
    expect(gen.exercises.length).toBeGreaterThan(0)
    expect(gen.exercises.filter((e) => e.isFocus)).toHaveLength(1)
    expect(gen.exercises[0].isFocus).toBe(true)
    expect(getExercise(gen.exercises[0].exerciseId)?.mechanic).toBe('compound')
  })

  it('keeps prescriptions within sane bounds', () => {
    const gen = generateWorkout(input({ day: 'legs' }))
    for (const e of gen.exercises) {
      expect(e.targetSets).toBeGreaterThanOrEqual(1)
      expect(e.targetSets).toBeLessThanOrEqual(GENERATOR_CONFIG.maxSetsPerExercise)
      expect(e.targetReps).toBeGreaterThan(0)
      expect(e.restSeconds).toBeGreaterThan(0)
    }
  })

  it('drops a severely fatigued muscle and notes it', () => {
    const rec = freshRecovery()
    rec.find((s) => s.muscleGroupId === 1)!.recoveredPct = 20 // Chest fatigued
    const gen = generateWorkout(input({ day: 'push', recovery: rec }))
    expect(gen.notes.join(' ')).toMatch(/Chest/)
    const hasChestPrimary = gen.exercises.some((e) =>
      getExercise(e.exerciseId)?.muscles.some((m) => m.muscleGroupId === 1 && m.role === 'primary'),
    )
    expect(hasChestPrimary).toBe(false)
  })

  it('applies progressive overload from the last working weight', () => {
    const first = generateWorkout(input({ day: 'push' })).exercises[0]
    const withHistory = generateWorkout(
      input({ day: 'push', lastWeightByExercise: new Map([[first.exerciseId, 100]]) }),
    )
    const same = withHistory.exercises.find((e) => e.exerciseId === first.exerciseId)!
    expect(same.targetWeightKg).toBe(102.5) // round(100 * 1.025, 2.5)
  })

  it('respects the bodyweight-only filter', () => {
    const gen = generateWorkout(input({ day: 'push', plan: { ...PLAN, bodyweightOnly: true } }))
    for (const e of gen.exercises) {
      expect(getExercise(e.exerciseId)?.equipment).toBe('body only')
    }
  })
})
