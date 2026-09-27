// @vitest-environment jsdom

import 'fake-indexeddb/auto'
import { renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { WorkoutDB } from '../../db/db'
import type { ExerciseSet, Workout, WorkoutExercise } from '../../types'
import { loadExerciseFrequencySnapshot, useCompletedExerciseCounts } from './useCompletedExerciseCounts'

function workout(id: string, status: Workout['status']): Workout {
  return {
    id, name: id, status, source: 'manual', startedAt: 100,
    completedAt: status === 'completed' ? 200 : null,
    programId: null, programTemplateId: null, programCycleIndex: null,
  }
}

function slot(id: string, workoutId: string, exerciseId: string): WorkoutExercise {
  return {
    id, workoutId, exerciseId, orderIndex: 0, isFocus: false, supersetGroup: null,
    targetSets: null, targetReps: null, targetWeightKg: null, restSeconds: null,
    progressionAction: null, progressionReasons: [],
  }
}

function set(id: string, workoutExerciseId: string): ExerciseSet {
  return {
    id, workoutExerciseId, setIndex: 0, reps: 8, weightKg: 50,
    durationS: null, distanceM: null, incline: null, resistance: null,
    isWarmup: false, note: null, multiplier: 1, rir: null, hitFailure: false, loggedAt: 150,
  }
}

describe('Library frequency snapshot', () => {
  it('reads only performed work in completed sessions and reflects source-row changes', async () => {
    const database = new WorkoutDB(`library-frequency-${crypto.randomUUID()}`)
    try {
      await database.workouts.bulkAdd([
        workout('done', 'completed'), workout('active', 'in_progress'),
        { ...workout('later', 'completed'), completedAt: 400 },
      ])
      await database.workoutExercises.bulkAdd([
        slot('press-done', 'done', 'press'), slot('press-active', 'active', 'press'),
        slot('bike-done', 'done', 'bike'), slot('squat-done', 'done', 'squat'),
        slot('press-later', 'later', 'press'),
      ])
      await database.exerciseSets.bulkAdd([
        set('set-1', 'press-done'), set('set-2', 'press-active'),
        { ...set('set-3', 'bike-done'), reps: null, durationS: 600 },
        { ...set('set-4', 'squat-done'), loggedAt: 350 },
        { ...set('set-5', 'press-later'), loggedAt: 450 },
      ])

      const initial = await loadExerciseFrequencySnapshot(300, database)
      expect(Object.fromEntries(initial.counts)).toEqual({
        press: 1, bike: 1,
      })
      expect(initial.nextBoundary).toBe(350)

      await database.exerciseSets.delete('set-1')
      expect([...((await loadExerciseFrequencySnapshot(300, database)).counts)]).toEqual([['bike', 1]])

      await database.workouts.update('active', { status: 'completed', completedAt: 250 })
      expect(Object.fromEntries((await loadExerciseFrequencySnapshot(300, database)).counts)).toEqual({
        press: 1, bike: 1,
      })

      const afterFutureSet = await loadExerciseFrequencySnapshot(350, database)
      expect(Object.fromEntries(afterFutureSet.counts)).toEqual({ press: 1, bike: 1, squat: 1 })
      expect(afterFutureSet.nextBoundary).toBe(400)

      const afterFutureWorkout = await loadExerciseFrequencySnapshot(400, database)
      expect(Object.fromEntries(afterFutureWorkout.counts)).toEqual({ press: 1, bike: 1, squat: 1 })
      expect(afterFutureWorkout.nextBoundary).toBe(450)

      const afterLastBoundary = await loadExerciseFrequencySnapshot(450, database)
      expect(Object.fromEntries(afterLastBoundary.counts)).toEqual({ press: 2, bike: 1, squat: 1 })
      expect(afterLastBoundary.nextBoundary).toBeNull()
    } finally {
      await database.delete()
    }
  })

  it('refreshes a mounted library when a future set becomes current without a DB write', async () => {
    const database = new WorkoutDB(`library-frequency-timer-${crypto.randomUUID()}`)
    const futureAt = Date.now() + 2_000
    await database.workouts.add({ ...workout('done', 'completed'), startedAt: futureAt - 100, completedAt: futureAt - 50 })
    await database.workoutExercises.add(slot('press-done', 'done', 'press'))
    await database.exerciseSets.add({ ...set('set-1', 'press-done'), loggedAt: futureAt })

    const view = renderHook(() => useCompletedExerciseCounts(database))
    try {
      await waitFor(() => expect(view.result.current).toBeDefined())
      expect(view.result.current?.has('press')).toBe(false)
      await waitFor(() => expect(view.result.current?.get('press')).toBe(1), { timeout: 5_000 })
    } finally {
      view.unmount()
      await database.delete()
    }
  })
})
