// @vitest-environment node

import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { EXERCISES, hydrateCustomExercises } from './content'
import { addExerciseToWorkout, createWorkout } from './operations'
import type { WorkoutExercise } from '../types'

function slot(id: string, workoutId: string, orderIndex: number): WorkoutExercise {
  return {
    id,
    workoutId,
    exerciseId: EXERCISES[0].id,
    orderIndex,
    isFocus: false,
    supersetGroup: null,
    targetSets: 3,
    targetReps: 10,
    targetWeightKg: null,
    restSeconds: 90,
    progressionAction: null,
    progressionReasons: [],
  }
}

describe('manual workout exercise ordering', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
  })

  afterEach(async () => {
    await db.delete()
    hydrateCustomExercises([])
  })

  it('appends after gaps and serializes concurrent additions', async () => {
    const workoutId = await createWorkout('Exercise ordering')
    await db.workoutExercises.bulkPut([
      slot('we-first', workoutId, 0),
      slot('we-gap', workoutId, 2),
    ])

    const addedIds = await Promise.all([
      addExerciseToWorkout(workoutId, EXERCISES[1].id),
      addExerciseToWorkout(workoutId, EXERCISES[2].id),
    ])

    const rows = await db.workoutExercises.where({ workoutId }).sortBy('orderIndex')
    expect(rows.map((row) => row.orderIndex)).toEqual([0, 2, 3, 4])
    expect(new Set(rows.map((row) => row.orderIndex)).size).toBe(rows.length)
    expect(new Set(addedIds).size).toBe(2)
  })
})
