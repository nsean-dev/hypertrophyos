// @vitest-environment node

import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { describe, expect, it } from 'vitest'
import { WorkoutDB } from './db'

const CURRENT_TABLES = [
  'bodyMetrics',
  'customExercises',
  'exerciseFeedback',
  'exerciseSetSegments',
  'exerciseSets',
  'gymEquipment',
  'gymProfiles',
  'planConfig',
  'programCycleOverrides',
  'programs',
  'progressPhotos',
  'settings',
  'templateExercises',
  'workoutExercises',
  'workoutTemplates',
  'workouts',
]

describe('WorkoutDB schema upgrades', () => {
  it('upgrades a v1 database through v11 without losing legacy rows', async () => {
    const name = `hypertrophyos-schema-${Date.now()}-${Math.random().toString(36).slice(2)}`
    const legacy = new Dexie(name)
    legacy.version(1).stores({
      workouts: 'id, status, completedAt, startedAt',
      workoutExercises: 'id, workoutId, exerciseId, orderIndex',
      exerciseSets: 'id, workoutExerciseId, loggedAt',
      settings: 'id',
    })
    await legacy.open()
    await legacy.table('workouts').put({
      id: 'legacy-workout',
      name: 'Legacy session',
      status: 'completed',
      startedAt: 100,
      completedAt: 200,
    })
    await legacy.table('exerciseSets').put({
      id: 'legacy-set',
      workoutExerciseId: 'legacy-slot',
      loggedAt: 200,
    })
    legacy.close()

    const current = new WorkoutDB(name)
    try {
      await current.open()

      expect(current.verno).toBe(11)
      expect(current.tables.map((table) => table.name).sort()).toEqual(CURRENT_TABLES)
      await expect(current.workouts.get('legacy-workout')).resolves.toMatchObject({
        id: 'legacy-workout',
        name: 'Legacy session',
      })
      await expect(current.exerciseSets.get('legacy-set')).resolves.toMatchObject({
        id: 'legacy-set',
        workoutExerciseId: 'legacy-slot',
      })
      expect(current.exerciseSetSegments.schema.indexes.map((index) => index.name)).toEqual([
        'exerciseSetId',
        '[exerciseSetId+segmentIndex]',
      ])
    } finally {
      current.close()
      await Dexie.delete(name)
    }
  })
})
