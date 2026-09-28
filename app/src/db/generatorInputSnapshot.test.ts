// @vitest-environment node

import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ExerciseSet, SetSegment, Workout, WorkoutExercise } from '../types'

const { recoveryCalls } = vi.hoisted(() => ({ recoveryCalls: [] as unknown[][] }))

vi.mock('../engines/recovery', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../engines/recovery')>()
  return {
    ...actual,
    computeRecovery: (...args: Parameters<typeof actual.computeRecovery>) => {
      recoveryCalls.push(args)
      return actual.computeRecovery(...args)
    },
  }
})

import { EXERCISES } from './content'
import { db, DEFAULT_PLAN, DEFAULT_SETTINGS, WorkoutDB } from './db'
import { generateAndCreateWorkout } from './operations'
import type { RecoveryOpts } from '../engines/recovery'

describe('generator input snapshots with real Dexie transactions', () => {
  let peer: WorkoutDB | undefined

  beforeEach(async () => {
    recoveryCalls.length = 0
    await db.delete()
    await db.open()
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    peer?.close()
    peer = undefined
    await db.delete()
  })

  it('keeps logged sets, exercise slots, and grouped bouts coherent across a concurrent deletion', async () => {
    const now = Date.now()
    const exercise = EXERCISES.find((row) => row.category === 'strength' && row.muscles.length > 0)!
    const workout: Workout = {
      id: 'w_generator_snapshot',
      name: 'Generator source history',
      status: 'completed',
      source: 'manual',
      startedAt: now - 10_000,
      completedAt: now - 5_000,
      programId: null,
      programTemplateId: null,
      programCycleIndex: null,
    }
    const slot: WorkoutExercise = {
      id: 'we_generator_snapshot',
      workoutId: workout.id,
      exerciseId: exercise.id,
      orderIndex: 0,
      isFocus: false,
      supersetGroup: null,
      targetSets: 3,
      targetReps: 8,
      targetWeightKg: 60,
      restSeconds: 90,
      progressionAction: null,
      progressionReasons: [],
    }
    const set: ExerciseSet = {
      id: 's_generator_snapshot',
      workoutExerciseId: slot.id,
      setIndex: 0,
      reps: 8,
      weightKg: 60,
      durationS: null,
      distanceM: null,
      incline: null,
      resistance: null,
      setType: 'drop',
      isWarmup: false,
      note: null,
      multiplier: 1,
      partialReps: null,
      rir: null,
      hitFailure: false,
      loggedAt: now - 1_000,
    }
    const segment: SetSegment = {
      id: 'ss_generator_snapshot',
      exerciseSetId: set.id,
      segmentIndex: 0,
      reps: 4,
      weightKg: 40,
      partialReps: null,
      rir: null,
      hitFailure: false,
      restSeconds: 15,
      loggedAt: now - 900,
    }

    await db.settings.put(DEFAULT_SETTINGS)
    await db.planConfig.put(DEFAULT_PLAN)
    await db.workouts.put(workout)
    await db.workoutExercises.put(slot)
    await db.exerciseSets.put(set)
    await db.exerciseSetSegments.put(segment)

    peer = new WorkoutDB(db.name)
    await peer.open()
    const backend = peer.backendDB()
    const original = db.core.transaction.bind(db.core)
    let concurrentDelete: Promise<void> | undefined
    const generatorSourceReads: string[][] = []
    vi.spyOn(db.core, 'transaction').mockImplementation((stores, mode, options) => {
      const read = original(stores, mode, options)
      if (mode === 'readonly' && stores.includes('exerciseSets')) {
        generatorSourceReads.push([...stores])
        if (!concurrentDelete) {
          const writer = backend.transaction(
            ['workouts', 'workoutExercises', 'exerciseSets', 'exerciseSetSegments'],
            'readwrite',
          )
          concurrentDelete = new Promise<void>((resolve, reject) => {
            writer.oncomplete = () => resolve()
            writer.onabort = () => reject(writer.error)
          })
          writer.objectStore('workouts').delete(workout.id)
          writer.objectStore('workoutExercises').delete(slot.id)
          writer.objectStore('exerciseSets').delete(set.id)
          writer.objectStore('exerciseSetSegments').delete(segment.id)
        }
      }
      return read
    })

    await generateAndCreateWorkout()
    await concurrentDelete

    expect(generatorSourceReads).toHaveLength(1)
    expect(generatorSourceReads[0].sort()).toEqual([
      'exerciseSetSegments',
      'exerciseSets',
      'planConfig',
      'settings',
      'workoutExercises',
    ])
    expect(recoveryCalls).toHaveLength(1)
    const [sets, exerciseIdByWe, recoveryOptions] = recoveryCalls[0] as [
      ExerciseSet[],
      Map<string, string>,
      RecoveryOpts,
    ]
    expect(sets).toEqual([set])
    expect(exerciseIdByWe.get(slot.id)).toBe(exercise.id)
    expect(recoveryOptions.workoutIdByWe.get(slot.id)).toBe(workout.id)
    expect(recoveryOptions.segmentsBySet?.get(set.id)).toEqual([segment])
    expect(await db.workouts.get(workout.id)).toBeUndefined()
    expect(await db.exerciseSets.get(set.id)).toBeUndefined()
  })
})
