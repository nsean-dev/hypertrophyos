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

const FITNOTES = `Date,Exercise,Category,Weight (kg),Weight (lbs),Reps,Distance,Distance Unit,Time,Notes,Kind
2026-10-01,Bench Press (Barbell),Chest,80,,8,,,,First,wr
2026-10-01,Bench Press (Barbell),Chest,80,,8,,,,Second,wr
2026-10-01,Unknown Lift,Chest,20,,10,,,,,wr`

const FITNOTES_ANDROID = `Date,Exercise,Category,Weight,Weight Unit,Reps,Distance,Distance Unit,Time,Comment
2026-10-01,Bench Press (Barbell),Chest,80,kg,8,,,,First
2026-10-01,Bench Press (Barbell),Chest,176.37,lbs,8,,,,Second
2026-10-01,Unknown Lift,Chest,20,kg,10,,,,`

const FITBOD = `Date,Exercise,Reps,Weight(kg),Duration(s),Distance(m),Incline,Resistance,isWarmup,Note,multiplier
2026-10-03 07:00:00 +0000,Bench Press (Barbell),8,40,0,0,0,0,false,Single,1
2026-10-03 07:00:00 +0000,Bench Press (Barbell),8,40,0,0,0,0,false,Pair,2
2026-10-03 07:20:00 +0000,"Running, Treadmill",0,0,1800,5000,0,4,false,Flat,1
2026-10-03 07:20:00 +0000,"Running, Treadmill",0,0,1800,5000,3,4,false,Hill,1`

const STRONGLIFTS = `Date (yyyy/mm/dd),Start Time (h:mm),Workout Name,Duration (hours),Exercise,Set 1 (KG),Set 1 (Reps),Set 2 (KG),Set 2 (Reps)
2026/10/03,7:00 AM,A,0.75,Bench Press (Barbell),80,5,80,5
2026/10/03,7:00 AM,A,0.75,Unknown Lift,20,10,,
2026/10/03,6:00 PM,B,0.5,Bench Press (Barbell),85,5,,`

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

  it('keeps repeated FitNotes iOS sets in one dated workout and skips them on re-import', async () => {
    const first = await importExternalWorkoutCsv(FITNOTES)
    expect(first).toMatchObject({
      workoutsCreated: 1, setsImported: 2, unmatchedExercises: ['Unknown Lift'],
      duplicateSetsSkipped: 0,
    })
    expect((await db.workouts.toArray()).map((workout) => workout.name)).toEqual(['FitNotes Workout'])
    expect((await db.exerciseSets.toArray()).sort((a, b) => a.setIndex - b.setIndex).map((set) => set.note))
      .toEqual(['First', 'Second'])

    const second = await importExternalWorkoutCsv(FITNOTES)
    expect(second).toMatchObject({ workoutsCreated: 0, setsImported: 0, duplicateSetsSkipped: 2 })
    expect(await db.exerciseSets.count()).toBe(2)
  })

  it('adds FitNotes Android sets with converted load and guards duplicates on re-import', async () => {
    const first = await importExternalWorkoutCsv(FITNOTES_ANDROID)
    expect(first).toMatchObject({
      workoutsCreated: 1, setsImported: 2, unmatchedExercises: ['Unknown Lift'],
      duplicateSetsSkipped: 0,
    })
    expect((await db.workouts.toArray()).map((workout) => workout.name)).toEqual(['FitNotes Workout'])
    const sets = (await db.exerciseSets.toArray()).sort((a, b) => a.setIndex - b.setIndex)
    expect(sets.map((set) => set.note)).toEqual(['First', 'Second'])
    expect(sets[0].weightKg).toBe(80)
    expect(sets[1].weightKg).toBeCloseTo(80, 2)

    const second = await importExternalWorkoutCsv(FITNOTES_ANDROID)
    expect(second).toMatchObject({ workoutsCreated: 0, setsImported: 0, duplicateSetsSkipped: 2 })
  })

  it('keeps Fitbod multiplier and incline variants distinct across imports', async () => {
    const first = await importExternalWorkoutCsv(FITBOD)
    expect(first).toMatchObject({ workoutsCreated: 1, setsImported: 4, duplicateSetsSkipped: 0 })
    const sets = await db.exerciseSets.toArray()
    expect(sets.filter((set) => set.weightKg === 40).map((set) => set.multiplier).sort()).toEqual([1, 2])
    expect(sets.filter((set) => set.distanceM === 5000).map((set) => set.incline).sort()).toEqual([0, 3])
    expect(sets.filter((set) => set.distanceM === 5000).every((set) => set.setType === 'timed')).toBe(true)

    const second = await importExternalWorkoutCsv(FITBOD)
    expect(second).toMatchObject({ workoutsCreated: 0, setsImported: 0, duplicateSetsSkipped: 4 })
    expect(await db.exerciseSets.count()).toBe(4)
  })

  it('imports StrongLifts sets from separate same-day sessions without duplicating them on re-import', async () => {
    const first = await importExternalWorkoutCsv(STRONGLIFTS)
    expect(first).toMatchObject({
      workoutsCreated: 2, setsImported: 3, unmatchedExercises: ['Unknown Lift'], duplicateSetsSkipped: 0,
    })
    expect((await db.workouts.toArray()).map((row) => row.name).sort()).toEqual(['A', 'B'])
    expect((await db.exerciseSets.toArray()).map((set) => set.weightKg).sort((a, b) => (a ?? 0) - (b ?? 0)))
      .toEqual([80, 80, 85])

    const second = await importExternalWorkoutCsv(STRONGLIFTS)
    expect(second).toMatchObject({ workoutsCreated: 0, setsImported: 0, duplicateSetsSkipped: 3 })
    expect(await db.exerciseSets.count()).toBe(3)
  })

  it('adds a new cardio distance when FitNotes time and date match an existing set', async () => {
    const header = 'Date,Exercise,Category,Weight (kg),Weight (lbs),Reps,Distance,Distance Unit,Time,Notes,Kind'
    const row = (distance: number) =>
      `2026-10-02,"Running, Treadmill",Cardio,,,,${distance},km,30:00,,dt`
    await importExternalWorkoutCsv([header, row(5)].join('\n'))
    const second = await importExternalWorkoutCsv([header, row(5), row(6)].join('\n'))
    expect(second).toMatchObject({ workoutsCreated: 1, setsImported: 1, duplicateSetsSkipped: 1 })
    expect((await db.exerciseSets.toArray()).map((set) => set.distanceM).sort((a, b) => (a ?? 0) - (b ?? 0)))
      .toEqual([5000, 6000])
  })

  it('imports a user-matched name under the selected exercise and guards its duplicates', async () => {
    const matches = new Map([['Unknown Lift', 'Barbell_Bench_Press_-_Medium_Grip']])
    const first = await importExternalWorkoutCsv(FITNOTES, 'kg', matches)
    expect(first).toMatchObject({ setsImported: 3, unmatchedExercises: [], duplicateSetsSkipped: 0 })
    const wes = await db.workoutExercises.toArray()
    expect(wes).toHaveLength(2)
    expect(wes.every((we) => we.exerciseId === 'Barbell_Bench_Press_-_Medium_Grip')).toBe(true)

    const second = await importExternalWorkoutCsv(FITNOTES, 'kg', matches)
    expect(second).toMatchObject({ workoutsCreated: 0, setsImported: 0, duplicateSetsSkipped: 3 })
    expect(await db.exerciseSets.count()).toBe(3)
  })

  it('rejects a stale mapping before writing any workout', async () => {
    await expect(importExternalWorkoutCsv(FITNOTES, 'kg', new Map([['Unknown Lift', 'missing-id']])))
      .rejects.toThrow(/no longer in the library/)
    expect(await db.workouts.count()).toBe(0)
  })
})
