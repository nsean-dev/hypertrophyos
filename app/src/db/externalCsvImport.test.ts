// @vitest-environment node
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { hydrateCustomExercises } from './content'
import { importExternalWorkoutCsv } from './operations'

const HEVY = `title,start_time,end_time,description,exercise_title,superset_id,exercise_notes,set_index,set_type,weight_kg,reps,distance_km,duration_seconds,rpe
Morning,"5 Jan 2026, 07:00","5 Jan 2026, 07:45",,Bench Press (Barbell),,,0,normal,80,8,,,8
Evening,"5 Jan 2026, 18:00","5 Jan 2026, 18:45",,Bench Press (Barbell),,,0,normal,85,6,,,9
Evening,"5 Jan 2026, 18:00","5 Jan 2026, 18:45",,Unknown Lift,,,0,normal,20,10,,,`

describe('external workout import', () => {
  beforeEach(async () => {
    hydrateCustomExercises([])
    await db.delete()
    await db.open()
  })
  afterEach(async () => {
    await db.delete()
    hydrateCustomExercises([])
  })

  it('adds distinct same-day workouts, skips unmatched names, and does not duplicate on re-import', async () => {
    const first = await importExternalWorkoutCsv(HEVY)
    expect(first).toMatchObject({ workoutsCreated: 2, setsImported: 2, unmatchedExercises: ['Unknown Lift'], duplicateSetsSkipped: 0 })
    expect((await db.workouts.toArray()).map((workout) => workout.name).sort()).toEqual(['Evening', 'Morning'])
    expect((await db.exerciseSets.toArray()).map((set) => set.rir).sort()).toEqual([1, 2])
    expect((await db.exerciseSets.toArray()).every((set) => set.weightKg != null)).toBe(true)

    const second = await importExternalWorkoutCsv(HEVY)
    expect(second).toMatchObject({ workoutsCreated: 0, setsImported: 0, duplicateSetsSkipped: 2 })
    expect(await db.workouts.count()).toBe(2)
    expect(await db.exerciseSets.count()).toBe(2)
  })
})
