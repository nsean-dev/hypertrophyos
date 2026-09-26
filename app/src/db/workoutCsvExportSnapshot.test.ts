// @vitest-environment node

import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseWorkoutCsv } from '../lib/csv'
import { EXERCISES, hydrateCustomExercises } from './content'
import { db, WorkoutDB } from './db'
import { buildCustomExerciseRecord } from '../lib/customExercise'
import { addExerciseToWorkout, createWorkout, exportWorkoutsCsv, logSet } from './operations'

describe('workout CSV export snapshots with real Dexie transactions', () => {
  let peer: WorkoutDB | undefined

  beforeEach(async () => {
    await db.delete()
    await db.open()
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    peer?.close()
    peer = undefined
    await db.delete()
    hydrateCustomExercises([])
  })

  it('keeps a logged set with its parent exercise across a concurrent atomic deletion', async () => {
    const exercise = EXERCISES.find((row) => row.category === 'strength')!
    const workoutId = await createWorkout('CSV snapshot fixture')
    const slotId = await addExerciseToWorkout(workoutId, exercise.id)
    const setId = await logSet(slotId, { reps: 8, weightKg: 50, loggedAt: 1_754_236_800_000 })

    peer = new WorkoutDB(db.name)
    await peer.open()
    const backend = peer.backendDB()
    const original = db.core.transaction.bind(db.core)
    let concurrentWrite: Promise<void> | undefined
    const transaction = vi.spyOn(db.core, 'transaction').mockImplementation((stores, mode, options) => {
      const read = original(stores, mode, options)
      if (!concurrentWrite && mode === 'readonly' && stores.includes('exerciseSets')) {
        // Queue a real cross-connection delete after export's read begins. A snapshot must
        // include both the set and its slot, even though both records are deleted afterward.
        const writer = backend.transaction(['exerciseSets', 'workoutExercises'], 'readwrite')
        concurrentWrite = new Promise<void>((resolve, reject) => {
          writer.oncomplete = () => resolve()
          writer.onabort = () => reject(writer.error)
        })
        writer.objectStore('exerciseSets').delete(setId)
        writer.objectStore('workoutExercises').delete(slotId)
      }
      return read
    })

    const exported = await exportWorkoutsCsv()
    expect(concurrentWrite).toBeDefined()
    await concurrentWrite

    expect(parseWorkoutCsv(exported)).toMatchObject([
      { exercise: exercise.name, reps: 8, weightKg: 50 },
    ])
    expect(transaction).toHaveBeenCalledTimes(1)
    const [stores, mode] = transaction.mock.calls[0]
    expect(mode).toBe('readonly')
    expect([...stores].sort()).toEqual(['customExercises', 'exerciseSets', 'workoutExercises'])
    transaction.mockRestore()
    expect(parseWorkoutCsv(await exportWorkoutsCsv())).toEqual([])
  })

  it('exports custom exercise names from the same snapshot and sees a rename from another tab', async () => {
    const customExercise = buildCustomExerciseRecord({
      name: 'Snapshot custom lift',
      level: 'intermediate',
      mechanic: 'compound',
      primaryMuscleGroupId: 2,
    }, 'custom_csv_snapshot')
    await db.customExercises.add(customExercise)
    hydrateCustomExercises([customExercise])
    const workoutId = await createWorkout('CSV custom snapshot fixture')
    const slotId = await addExerciseToWorkout(workoutId, customExercise.id)
    await logSet(slotId, { reps: 8, weightKg: 50, loggedAt: 1_754_236_800_000 })

    peer = new WorkoutDB(db.name)
    await peer.open()
    const backend = peer.backendDB()
    const original = db.core.transaction.bind(db.core)
    let concurrentWrite: Promise<void> | undefined
    const transaction = vi.spyOn(db.core, 'transaction').mockImplementation((stores, mode, options) => {
      const read = original(stores, mode, options)
      if (!concurrentWrite && mode === 'readonly' && stores.includes('customExercises')) {
        const writer = backend.transaction(['customExercises'], 'readwrite')
        concurrentWrite = new Promise<void>((resolve, reject) => {
          writer.oncomplete = () => resolve()
          writer.onabort = () => reject(writer.error)
        })
        writer.objectStore('customExercises').put({
          ...customExercise,
          name: 'Renamed in another tab',
        })
      }
      return read
    })

    const exported = await exportWorkoutsCsv()
    expect(concurrentWrite).toBeDefined()
    await concurrentWrite

    expect(parseWorkoutCsv(exported)).toMatchObject([
      { exercise: 'Snapshot custom lift', reps: 8, weightKg: 50 },
    ])
    expect(transaction).toHaveBeenCalledTimes(1)
    const [stores, mode] = transaction.mock.calls[0]
    expect(mode).toBe('readonly')
    expect([...stores].sort()).toEqual(['customExercises', 'exerciseSets', 'workoutExercises'])
    transaction.mockRestore()
    expect(parseWorkoutCsv(await exportWorkoutsCsv())).toMatchObject([
      { exercise: 'Renamed in another tab', reps: 8, weightKg: 50 },
    ])
  })
})
