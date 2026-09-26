// @vitest-environment node

import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ExerciseSet, TemplateExercise, Workout, WorkoutExercise, WorkoutTemplate } from '../types'
import { EXERCISES } from './content'
import { db, WorkoutDB } from './db'
import { createWorkoutFromTemplateWithOptions } from './operations'

function createProgressionSnapshotFixture(now: number, templateTargetWeightKg = 100) {
  const exercise = EXERCISES.find((row) => row.category === 'strength')!
  const template: WorkoutTemplate = {
    id: 'wt_progression_snapshot',
    name: 'Progression snapshot',
    notes: null,
    source: 'manual',
    sourceWorkoutId: null,
    programId: null,
    programOrderIndex: null,
    createdAt: now,
    updatedAt: now,
  }
  const templateSlot: TemplateExercise = {
    id: 'te_progression_snapshot',
    templateId: template.id,
    exerciseId: exercise.id,
    orderIndex: 0,
    isFocus: false,
    supersetGroup: null,
    targetSets: 3,
    targetReps: 8,
    targetWeightKg: templateTargetWeightKg,
    minReps: 8,
    maxReps: 15,
    restSeconds: 90,
  }
  const history: Workout = {
    id: 'w_progression_snapshot',
    name: template.name,
    status: 'completed',
    source: 'template',
    startedAt: now - 10_000,
    completedAt: now - 8_000,
    programId: null,
    programTemplateId: null,
    programCycleIndex: null,
  }
  const historySlot: WorkoutExercise = {
    id: 'we_progression_snapshot',
    workoutId: history.id,
    exerciseId: exercise.id,
    orderIndex: 0,
    isFocus: false,
    supersetGroup: null,
    targetSets: 3,
    targetReps: 9,
    targetWeightKg: 100,
    minReps: 8,
    maxReps: 15,
    restSeconds: 90,
    progressionAction: null,
    progressionReasons: [],
  }
  const historySets: ExerciseSet[] = Array.from({ length: 3 }, (_, setIndex) => ({
    id: `s_progression_snapshot_${setIndex}`,
    workoutExerciseId: historySlot.id,
    setIndex,
    reps: 9,
    weightKg: 100,
    durationS: null,
    distanceM: null,
    incline: null,
    resistance: null,
    isWarmup: false,
    note: null,
    multiplier: 1,
    rir: null,
    hitFailure: false,
    loggedAt: now - 7_000 + setIndex,
  }))
  return { exercise, template, templateSlot, history, historySlot, historySets }
}

describe('progression history snapshots with real Dexie transactions', () => {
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
  })

  it('uses one coherent slot-and-performance snapshot across a concurrent edit', async () => {
    const now = Date.now()
    const { template, templateSlot, history, historySlot, historySets } =
      createProgressionSnapshotFixture(now)

    await db.workoutTemplates.add(template)
    await db.templateExercises.add(templateSlot)
    await db.workouts.add(history)
    await db.workoutExercises.add(historySlot)
    await db.exerciseSets.bulkAdd(historySets)

    peer = new WorkoutDB(db.name)
    await peer.open()
    const backend = peer.backendDB()
    const original = db.core.transaction.bind(db.core)
    let concurrentWrite: Promise<void> | undefined
    const progressionReads: string[][] = []
    let captureProgressionReads = true
    vi.spyOn(db.core, 'transaction').mockImplementation((stores, mode, options) => {
      const read = original(stores, mode, options)
      if (
        captureProgressionReads &&
        mode === 'readonly' &&
        stores.some((store) => store === 'workoutExercises' || store === 'exerciseSets')
      ) {
        progressionReads.push([...stores])
        if (!concurrentWrite) {
          // Place one atomic history edit between separate store reads. A shared read transaction
          // must instead see the old prescription and old performance together.
          const writer = backend.transaction(['workoutExercises', 'exerciseSets'], 'readwrite')
          concurrentWrite = new Promise<void>((resolve, reject) => {
            writer.oncomplete = () => resolve()
            writer.onabort = () => reject(writer.error)
          })
          writer.objectStore('workoutExercises').put({ ...historySlot, targetWeightKg: 80 })
          for (const set of historySets) {
            writer.objectStore('exerciseSets').put({ ...set, weightKg: 80 })
          }
        }
      }
      return read
    })

    const newWorkoutId = await createWorkoutFromTemplateWithOptions(template.id, {
      weightAdaptation: 'current_recommendation',
    })
    captureProgressionReads = false
    await concurrentWrite
    const newSlots = await db.workoutExercises.where('workoutId').equals(newWorkoutId).toArray()

    expect(progressionReads).toHaveLength(1)
    expect(progressionReads[0].sort()).toEqual(['exerciseSets', 'workoutExercises'])
    expect(newSlots).toHaveLength(1)
    expect(newSlots[0]).toMatchObject({
      targetSets: 3,
      targetReps: 10,
      targetWeightKg: 100,
      progressionAction: 'add_reps',
    })
    expect(await db.workoutExercises.get(historySlot.id)).toMatchObject({ targetWeightKg: 80 })
    expect(await db.exerciseSets.toArray()).toEqual(
      historySets.map((set) => ({ ...set, weightKg: 80 })),
    )
  })

  it('keeps latest-logged adaptation on one parent-and-set snapshot across an atomic deletion', async () => {
    const { template, templateSlot, history, historySlot, historySets } =
      createProgressionSnapshotFixture(Date.now(), 50)
    await db.workoutTemplates.add(template)
    await db.templateExercises.add(templateSlot)
    await db.workouts.add(history)
    await db.workoutExercises.add(historySlot)
    await db.exerciseSets.bulkAdd(historySets)

    peer = new WorkoutDB(db.name)
    await peer.open()
    const backend = peer.backendDB()
    const original = db.core.transaction.bind(db.core)
    let concurrentDelete: Promise<void> | undefined
    const historyReads: string[][] = []
    let captureHistoryReads = true
    vi.spyOn(db.core, 'transaction').mockImplementation((stores, mode, options) => {
      const read = original(stores, mode, options)
      if (
        captureHistoryReads &&
        mode === 'readonly' &&
        stores.some((store) => store === 'workoutExercises' || store === 'exerciseSets')
      ) {
        historyReads.push([...stores])
        if (!concurrentDelete) {
          // A latest_logged read must not lose the slot/set association if another tab deletes
          // both records after this snapshot starts.
          const writer = backend.transaction(['workoutExercises', 'exerciseSets'], 'readwrite')
          concurrentDelete = new Promise<void>((resolve, reject) => {
            writer.oncomplete = () => resolve()
            writer.onabort = () => reject(writer.error)
          })
          writer.objectStore('workoutExercises').delete(historySlot.id)
          for (const set of historySets) writer.objectStore('exerciseSets').delete(set.id)
        }
      }
      return read
    })

    const newWorkoutId = await createWorkoutFromTemplateWithOptions(template.id, {
      weightAdaptation: 'latest_logged',
    })
    captureHistoryReads = false
    await concurrentDelete
    const newSlots = await db.workoutExercises.where('workoutId').equals(newWorkoutId).toArray()

    expect(historyReads).toHaveLength(1)
    expect(historyReads[0].sort()).toEqual(['exerciseSets', 'workoutExercises'])
    expect(newSlots).toHaveLength(1)
    expect(newSlots[0].targetWeightKg).toBe(100)
    expect(await db.workoutExercises.get(historySlot.id)).toBeUndefined()
    expect(await db.exerciseSets.toArray()).toEqual([])
  })
})
