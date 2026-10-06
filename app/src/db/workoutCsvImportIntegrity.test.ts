// @vitest-environment node
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { hydrateCustomExercises } from './content'
import {
  addExerciseToWorkout, createCustomExercise, createWorkout,
  exportWorkoutsCsv, importWorkoutCsv, logSet,
} from './operations'
import { formatExportDate, toWorkoutCsv, type ParsedSetRow } from '../lib/csv'
import { buildEnhancedWorkoutReport } from '../lib/enhancedWorkoutReport'

const AT = Date.parse('2026-09-14T12:00:00Z')
function row(patch: Partial<ParsedSetRow> = {}): ParsedSetRow {
  const loggedAt = patch.loggedAt ?? AT
  return {
    date: formatExportDate(loggedAt), loggedAt,
    exercise: 'Barbell Bench Press - Medium Grip', reps: 8, weightKg: 60,
    durationS: null, distanceM: null, incline: null, resistance: null,
    isWarmup: false, note: null, multiplier: 1, setType: 'normal', side: null,
    ...patch,
  }
}

describe('workout CSV source integrity', () => {
  beforeEach(async () => {
    hydrateCustomExercises([])
    await db.delete()
    await db.open()
  })
  afterEach(async () => {
    await db.delete()
    hydrateCustomExercises([])
  })

  it('includes all retained set times in an imported completed report', async () => {
    const lastAt = AT + 10 * 60_000
    const result = await importWorkoutCsv(toWorkoutCsv([
      row({ loggedAt: lastAt, weightKg: 65 }), row(),
    ]))

    expect(result).toMatchObject({ workoutsCreated: 1, setsImported: 2 })
    const [workout] = await db.workouts.toArray()
    expect(workout.startedAt).toBe(AT)
    expect(workout.completedAt).toBe(lastAt)
    expect((await db.exerciseSets.toArray()).map(set => set.loggedAt).sort()).toEqual([AT, lastAt])
    const report = await buildEnhancedWorkoutReport(workout.id)
    expect(report.exercises[0].sets).toHaveLength(2)
    expect(report.volumeKg).toBe(1000)
  })

  it('does not extend completion to the time of an unmatched exercise', async () => {
    const lastAt = AT + 10 * 60_000
    await importWorkoutCsv(toWorkoutCsv([
      row(), row({ loggedAt: lastAt, weightKg: 65 }),
      row({ exercise: 'Unknown CSV exercise', loggedAt: lastAt + 60_000 }),
    ]))

    expect((await db.workouts.toArray())[0].completedAt).toBe(lastAt)
  })

  it('keeps opposite sides while skipping an identical same-side re-import', async () => {
    const exerciseId = await createCustomExercise({
      name: 'CSV unilateral curl', category: 'strength', level: 'beginner',
      mechanic: 'isolation', equipment: 'dumbbell', primaryMuscleGroupId: 7,
      laterality: 'unilateral',
    })
    const workoutId = await createWorkout('Left side logged')
    const slotId = await addExerciseToWorkout(workoutId, exerciseId)
    await logSet(slotId, { reps: 8, weightKg: 20, side: 'left', loggedAt: AT })
    const rightCsv = toWorkoutCsv([row({ exercise: 'CSV unilateral curl', weightKg: 20, side: 'right' })])

    expect(await importWorkoutCsv(rightCsv)).toMatchObject({ setsImported: 1, duplicateSetsSkipped: 0 })
    expect((await db.exerciseSets.toArray()).map(set => set.side).sort()).toEqual(['left', 'right'])
    expect(await importWorkoutCsv(rightCsv)).toMatchObject({ setsImported: 0, duplicateSetsSkipped: 1 })
    expect(await importWorkoutCsv(await exportWorkoutsCsv()))
      .toMatchObject({ setsImported: 0, duplicateSetsSkipped: 2 })
  })

  it('matches legacy rows without a side to existing bilateral rows', async () => {
    await importWorkoutCsv(toWorkoutCsv([row()]))
    const exported = await exportWorkoutsCsv()
    const legacy = exported.split('\n').map(line => line.slice(0, line.lastIndexOf(','))).join('\n')

    expect(await importWorkoutCsv(legacy)).toMatchObject({ setsImported: 0, duplicateSetsSkipped: 1 })
  })
})
