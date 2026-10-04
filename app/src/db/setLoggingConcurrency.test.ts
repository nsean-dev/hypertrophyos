// @vitest-environment node

import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { EXERCISES } from './content'
import { db } from './db'
import { parseWorkoutCsv } from '../lib/csv'
import {
  addExerciseToWorkout,
  createWorkout,
  exportHypertrophyOSBackup,
  exportWorkoutsCsv,
  logGroupedSet,
  logSet,
  parseHypertrophyOSBackupJson,
  removeWorkoutExercise,
} from './operations'

describe('workout slot removal while logging', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
  })

  afterEach(async () => {
    await db.delete()
  })

  it.each([
    { kind: 'ordinary', order: 'remove-first', expectLogSuccess: false },
    { kind: 'ordinary', order: 'log-first', expectLogSuccess: true },
    { kind: 'grouped', order: 'remove-first', expectLogSuccess: false },
    { kind: 'grouped', order: 'log-first', expectLogSuccess: true },
  ] as const)(
    'keeps %s logging and removal consistent when $order transactions overlap',
    async ({ kind, order, expectLogSuccess }) => {
      const workoutId = await createWorkout('Slot removal race')
      const exerciseId = EXERCISES.find((exercise) => exercise.category === 'strength')!.id
      const workoutExerciseId = await addExerciseToWorkout(workoutId, exerciseId)

      const startLogging = () => kind === 'ordinary'
        ? logSet(workoutExerciseId, { reps: 8, weightKg: 60 })
        : logGroupedSet(workoutExerciseId, { reps: 8, weightKg: 60, setType: 'drop' }, [
          { reps: 4, weightKg: 40 },
        ])
      let removal: Promise<void>
      let logging: Promise<string>
      if (order === 'remove-first') {
        removal = removeWorkoutExercise(workoutExerciseId)
        logging = startLogging()
      } else {
        logging = startLogging()
        removal = removeWorkoutExercise(workoutExerciseId)
      }

      const [removeResult, logResult] = await Promise.allSettled([removal, logging])
      expect(removeResult.status).toBe('fulfilled')
      if (expectLogSuccess) {
        expect(logResult.status).toBe('fulfilled')
        if (logResult.status === 'fulfilled') expect(logResult.value).toMatch(/^s_/)
      } else {
        expect(logResult.status).toBe('rejected')
        if (logResult.status === 'rejected') {
          expect(logResult.reason).toMatchObject({
            message: expect.stringMatching(/exercise slot.*not found/i),
          })
        }
      }

      expect(await db.workoutExercises.get(workoutExerciseId)).toBeUndefined()
      expect(await db.exerciseSets.where({ workoutExerciseId }).toArray()).toEqual([])
      expect(await db.exerciseSetSegments.count()).toBe(0)

      const backup = parseHypertrophyOSBackupJson(await exportHypertrophyOSBackup())
      expect(backup.data.exerciseSets).toEqual([])
      expect(backup.data.exerciseSetSegments).toEqual([])
      expect(parseWorkoutCsv(await exportWorkoutsCsv())).toEqual([])
    },
  )
})
