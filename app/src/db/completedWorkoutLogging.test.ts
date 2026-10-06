// @vitest-environment node
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from './db'
import {
  addExerciseToWorkout, completeWorkout, createPastWorkout, createWorkout,
  logGroupedSet, logSet,
} from './operations'
import { buildEnhancedWorkoutReport } from '../lib/enhancedWorkoutReport'
import { computeWeeklyTargets, summarizeTargets, weekBounds } from '../engines/targets'

const BENCH = 'Barbell_Bench_Press_-_Medium_Grip'
const NOW = Date.parse('2026-10-06T12:00:00Z')
const PAST = Date.parse('2026-09-14T12:00:00Z')

describe('completed-workout logging dates', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
    vi.spyOn(Date, 'now').mockReturnValue(NOW)
  })
  afterEach(async () => {
    vi.restoreAllMocks()
    await db.delete()
  })

  it.each(['ordinary', 'grouped', 'warmup', 'activity'] as const)(
    'keeps backfilled %s entry in the completed session report',
    async (kind) => {
      const workoutId = await createPastWorkout('September workout', PAST)
      const exerciseId = kind === 'activity' ? 'Bicycling' : BENCH
      const slotId = await addExerciseToWorkout(workoutId, exerciseId)
      if (kind === 'grouped') {
        await logGroupedSet(slotId, { reps: 8, weightKg: 60, setType: 'drop' }, [{ reps: 5, weightKg: 40 }])
      } else {
        await logSet(slotId, kind === 'activity'
          ? { durationS: 137, distanceM: 1234 }
          : { reps: 8, weightKg: 60, isWarmup: kind === 'warmup' })
      }

      const [set] = await db.exerciseSets.toArray()
      expect(set.loggedAt).toBe(PAST)
      expect((await db.exerciseSetSegments.toArray()).every(bout => bout.loggedAt === PAST)).toBe(true)
      const report = await buildEnhancedWorkoutReport(workoutId)
      expect(report.exercises[0].sets).toHaveLength(1)
      expect(report.volumeKg).toBe(kind === 'ordinary' ? 480 : kind === 'grouped' ? 680 : 0)
      if (kind === 'ordinary' || kind === 'grouped') {
        const targetsAt = (at: number) => {
          const { start, end } = weekBounds(at)
          return summarizeTargets(computeWeeklyTargets([set], new Map([[slotId, exerciseId]]), {
            weekStart: start, weekEnd: end, goal: 'build_muscle',
          }).muscles).completed
        }
        expect(targetsAt(PAST)).toBeGreaterThan(0)
        expect(targetsAt(NOW)).toBe(0)
      }
    },
  )

  it('dates an appended correction at completion while live sets keep the current time', async () => {
    const workoutId = await createWorkout('Originally live')
    const slotId = await addExerciseToWorkout(workoutId, BENCH)
    const liveSetId = await logSet(slotId, { reps: 8, weightKg: 60 })
    await completeWorkout(workoutId)
    vi.mocked(Date.now).mockReturnValue(NOW + 86_400_000)

    const correctionId = await logSet(slotId, { reps: 10, weightKg: 60 })

    expect((await db.exerciseSets.get(liveSetId))!.loggedAt).toBe(NOW)
    expect((await db.exerciseSets.get(correctionId))!.loggedAt).toBe(NOW)
    expect((await buildEnhancedWorkoutReport(workoutId)).exercises[0].sets).toHaveLength(2)
  })

  it('preserves explicit parent and child timestamps in a completed session', async () => {
    const workoutId = await createPastWorkout('Authored dates', PAST)
    const slotId = await addExerciseToWorkout(workoutId, BENCH)
    const setId = await logSet(slotId, { reps: 8, loggedAt: PAST - 60_000 })
    const groupedId = await logGroupedSet(slotId, {
      reps: 8, setType: 'drop', loggedAt: PAST - 30_000,
    }, [{ reps: 5 }, { reps: 3, loggedAt: PAST - 10_000 }])

    expect((await db.exerciseSets.get(setId))!.loggedAt).toBe(PAST - 60_000)
    expect((await db.exerciseSets.get(groupedId))!.loggedAt).toBe(PAST - 30_000)
    const bouts = await db.exerciseSetSegments.where({ exerciseSetId: groupedId }).sortBy('segmentIndex')
    expect(bouts.map(bout => bout.loggedAt)).toEqual([PAST - 30_000, PAST - 10_000])
  })
})
