// @vitest-environment node
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db'
import {
  addExerciseToWorkout,
  completeWorkout,
  createWorkout,
  deleteWorkout,
  exportHypertrophyOSBackup,
  parseHypertrophyOSBackupJson,
} from '../operations'

const BENCH = 'Barbell_Bench_Press_-_Medium_Grip'

describe('workout slot ownership', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
  })
  afterEach(async () => {
    await db.delete()
  })

  it('rejects a stale library selection after workout deletion without invalidating the backup', async () => {
    const workoutId = await createWorkout('Discarded with the picker open')
    await deleteWorkout(workoutId)

    await expect(addExerciseToWorkout(workoutId, BENCH)).rejects.toThrow(/workout not found/i)

    expect(await db.workoutExercises.count()).toBe(0)
    expect(await db.exerciseSets.count()).toBe(0)
    const backup = parseHypertrophyOSBackupJson(await exportHypertrophyOSBackup())
    expect(backup.data.workouts).toEqual([])
    expect(backup.data.workoutExercises).toEqual([])
  })

  it('serializes addition with deletion so neither transaction can leave an orphan slot', async () => {
    const workoutId = await createWorkout('Concurrent deletion')
    const outcomes = await Promise.allSettled([
      deleteWorkout(workoutId),
      addExerciseToWorkout(workoutId, BENCH),
    ])
    expect(outcomes[0].status).toBe('fulfilled')
    expect(await db.workouts.get(workoutId)).toBeUndefined()
    expect(await db.workoutExercises.where({ workoutId }).count()).toBe(0)
    parseHypertrophyOSBackupJson(await exportHypertrophyOSBackup())
  })

  it('allows adding a slot to an existing completed workout for history correction', async () => {
    const workoutId = await createWorkout('Completed workout')
    await completeWorkout(workoutId)

    const slotId = await addExerciseToWorkout(workoutId, BENCH)

    expect(await db.workoutExercises.get(slotId)).toMatchObject({ workoutId, exerciseId: BENCH })
    parseHypertrophyOSBackupJson(await exportHypertrophyOSBackup())
  })
})
