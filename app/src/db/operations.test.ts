import { describe, it, expect } from 'vitest'
import {
  buildBodyMetricRecord,
  buildImportRecords,
  buildTemplateFromWorkout,
  buildWorkoutRecordsFromTemplate,
  normalizeBodyMetricPatch,
  normalizeHypertrophyOSBackup,
  parseHypertrophyOSBackupJson,
} from './operations'
import { EXERCISES } from './content'
import type { GroupedSession, ParsedSetRow } from '../lib/csv'
import type { WorkoutExercise, WorkoutTemplate, TemplateExercise } from '../types'

/** Deterministic id factory for asserting fresh-id behavior in pure builders. */
function idGen(): (prefix: string) => string {
  let n = 0
  return (prefix) => `${prefix}_${++n}`
}

function we(p: Partial<WorkoutExercise> = {}): WorkoutExercise {
  return {
    id: 'we_x',
    workoutId: 'w_x',
    exerciseId: EXERCISES[0].id,
    orderIndex: 0,
    isFocus: false,
    supersetGroup: null,
    targetSets: 3,
    targetReps: 10,
    targetWeightKg: 60,
    restSeconds: 90,
    ...p,
  }
}

function tpl(p: Partial<WorkoutTemplate> = {}): WorkoutTemplate {
  return {
    id: 'wt_x',
    name: 'My Template',
    notes: null,
    source: 'from_workout',
    sourceWorkoutId: 'w0',
    programId: null,
    programOrderIndex: null,
    createdAt: 1,
    updatedAt: 1,
    ...p,
  }
}

function te(p: Partial<TemplateExercise> = {}): TemplateExercise {
  return {
    id: 'te_x',
    templateId: 'wt_x',
    exerciseId: EXERCISES[0].id,
    orderIndex: 0,
    isFocus: false,
    supersetGroup: null,
    targetSets: 3,
    targetReps: 10,
    targetWeightKg: 60,
    restSeconds: 90,
    ...p,
  }
}

// EXERCISES[0].name is guaranteed to match exactly via findExerciseByName.
const KNOWN = EXERCISES[0].name
const FAKE = 'Zzz Nonexistent Lift 9000'

function row(p: Partial<ParsedSetRow> = {}): ParsedSetRow {
  return {
    date: '2026-06-23 23:00:45 +0000',
    loggedAt: 1000,
    exercise: KNOWN,
    reps: 5,
    weightKg: 60,
    durationS: null,
    distanceM: null,
    incline: null,
    resistance: null,
    isWarmup: false,
    note: null,
    multiplier: 1,
    ...p,
  }
}

function session(exercises: { name: string; rows: ParsedSetRow[] }[]): GroupedSession {
  return { dayKey: '2026-06-23', loggedAt: 1000, exercises }
}

describe('buildImportRecords', () => {
  it('skips a session where every exercise is unmatched (no ghost workout)', () => {
    const r = buildImportRecords([
      session([{ name: FAKE, rows: [row({ exercise: FAKE })] }]),
    ])
    expect(r.workouts).toHaveLength(0)
    expect(r.workoutExercises).toHaveLength(0)
    expect(r.exerciseSets).toHaveLength(0)
    expect(r.unmatched).toContain(FAKE)
  })

  it('creates a workout from matched exercises only, with contiguous order', () => {
    const r = buildImportRecords([
      session([
        { name: KNOWN, rows: [row(), row()] },
        { name: FAKE, rows: [row({ exercise: FAKE })] },
      ]),
    ])
    expect(r.workouts).toHaveLength(1)
    expect(r.workoutExercises).toHaveLength(1) // unmatched dropped
    expect(r.workoutExercises[0].orderIndex).toBe(0)
    expect(r.exerciseSets).toHaveLength(2)
    expect(r.unmatched).toContain(FAKE)
  })

  it('re-sanitizes numeric fields at the DB boundary (negative/NaN/zero-multiplier)', () => {
    const r = buildImportRecords([
      session([
        {
          name: KNOWN,
          rows: [row({ reps: -5, weightKg: NaN as unknown as number, multiplier: 0 })],
        },
      ]),
    ])
    const s = r.exerciseSets[0]
    expect(s.reps).toBeNull() // negative -> null
    expect(s.weightKg).toBeNull() // NaN -> null
    expect(s.multiplier).toBe(1) // 0 -> 1
  })
})

describe('body metric records', () => {
  it('sanitizes and clamps body-composition fields', () => {
    const patch = normalizeBodyMetricPatch({
      loggedAt: -1,
      bodyweightKg: Number.NaN,
      bodyFatPct: 145,
      waistCm: -20,
      chestCm: 120,
      note: '  check-in  ',
    })
    expect(patch.loggedAt).toBeGreaterThan(0)
    expect(patch.bodyweightKg).toBeNull()
    expect(patch.bodyFatPct).toBe(100)
    expect(patch.waistCm).toBeNull()
    expect(patch.chestCm).toBe(120)
    expect(patch.note).toBe('check-in')
  })

  it('builds a complete nullable record with deterministic id and time', () => {
    const metric = buildBodyMetricRecord({ bodyweightKg: 82.5, note: ' ' }, 'bm_test', 1234)
    expect(metric).toEqual({
      id: 'bm_test',
      loggedAt: 1234,
      bodyweightKg: 82.5,
      bodyFatPct: null,
      chestCm: null,
      waistCm: null,
      hipsCm: null,
      armCm: null,
      thighCm: null,
      note: null,
    })
  })
})

describe('buildTemplateFromWorkout', () => {
  it('copies prescription fields, reindexes order, mints fresh ids, links to template', () => {
    const wes = [
      we({
        id: 'a',
        orderIndex: 2,
        isFocus: true,
        supersetGroup: 1,
        targetSets: 4,
        targetReps: 8,
        targetWeightKg: 80,
        restSeconds: 120,
      }),
      we({ id: 'b', orderIndex: 5, exerciseId: EXERCISES[1].id }),
    ]
    const { template, templateExercises } = buildTemplateFromWorkout(
      { name: '  Push Day  ', source: 'from_workout', sourceWorkoutId: 'w_origin', wes },
      { now: 1000, makeId: idGen() },
    )
    expect(template.id).toBe('wt_1')
    expect(template.name).toBe('Push Day') // trimmed
    expect(template.source).toBe('from_workout')
    expect(template.sourceWorkoutId).toBe('w_origin')
    expect(template.programId).toBeNull()
    expect(template.programOrderIndex).toBeNull()
    expect(template.createdAt).toBe(1000)
    expect(template.updatedAt).toBe(1000)

    expect(templateExercises).toHaveLength(2)
    expect(templateExercises.map((t) => t.orderIndex)).toEqual([0, 1]) // contiguous, source-sorted
    expect(templateExercises[0].templateId).toBe('wt_1')
    expect(templateExercises[0].isFocus).toBe(true)
    expect(templateExercises[0].supersetGroup).toBe(1)
    expect(templateExercises[0].targetWeightKg).toBe(80)
    expect(templateExercises[0].restSeconds).toBe(120)
    expect(templateExercises[0].id).toBe('te_2') // fresh ids, minted after the template id
    expect(templateExercises[1].id).toBe('te_3')
  })

  it('is total on an empty workout (no slots; the DB op rejects the save)', () => {
    const { template, templateExercises } = buildTemplateFromWorkout(
      { name: 'Empty', source: 'from_workout', sourceWorkoutId: 'w', wes: [] },
      { now: 1, makeId: idGen() },
    )
    expect(templateExercises).toHaveLength(0)
    expect(template.name).toBe('Empty')
  })

  it('falls back to a default name when blank', () => {
    const { template } = buildTemplateFromWorkout(
      { name: '   ', source: 'manual', sourceWorkoutId: null, wes: [we()] },
      { now: 1, makeId: idGen() },
    )
    expect(template.name).toBe('Template')
    expect(template.sourceWorkoutId).toBeNull()
  })
})

describe('buildWorkoutRecordsFromTemplate', () => {
  it('creates an in-progress template workout with copied prescription and zero sets', () => {
    const template = tpl({ name: 'Leg Day' })
    const tes = [
      te({ id: 't1', orderIndex: 1, targetWeightKg: 100, isFocus: true }),
      te({ id: 't0', orderIndex: 0, exerciseId: EXERCISES[2].id }),
    ]
    const result = buildWorkoutRecordsFromTemplate(template, tes, { now: 5000, makeId: idGen() })

    expect(result.workout.id).toBe('w_1')
    expect(result.workout.status).toBe('in_progress')
    expect(result.workout.source).toBe('template')
    expect(result.workout.startedAt).toBe(5000)
    expect(result.workout.completedAt).toBeNull()
    expect(result.workout.name).toBe('Leg Day')

    // re-sorted by template orderIndex, then contiguous
    expect(result.workoutExercises.map((w) => w.exerciseId)).toEqual([
      EXERCISES[2].id,
      EXERCISES[0].id,
    ])
    expect(result.workoutExercises.map((w) => w.orderIndex)).toEqual([0, 1])
    expect(result.workoutExercises.every((w) => w.workoutId === 'w_1')).toBe(true)
    // A template is a plan, not a log: only workout + slots are produced, never ExerciseSet rows.
    expect(Object.keys(result)).toEqual(['workout', 'workoutExercises'])
  })

  it('preserves an unknown/deleted exerciseId verbatim (id is the source of truth)', () => {
    const result = buildWorkoutRecordsFromTemplate(
      tpl(),
      [te({ id: 't', exerciseId: 'Zzz_Deleted_Exercise_9000', orderIndex: 0 })],
      { now: 1, makeId: idGen() },
    )
    expect(result.workoutExercises).toHaveLength(1)
    expect(result.workoutExercises[0].exerciseId).toBe('Zzz_Deleted_Exercise_9000')
  })
})

describe('HypertrophyOS JSON backup', () => {
  function backupFixture() {
    return {
      app: 'HypertrophyOS',
      version: 1,
      exportedAt: 2000,
      data: {
        settings: {
          id: 'singleton',
          units: 'lb',
          defaultRestSeconds: 4000,
          bodyweightKg: 1200,
          onboardingCompletedAt: 1234,
        },
        planConfig: {
          id: 'singleton',
          workoutsPerWeek: 20,
          sessionDurationMin: 5,
          experience: 'intermediate',
          trainingSplit: 'push_pull_legs',
          goal: 'build_muscle',
          exerciseVariability: 'balanced',
          focusExercisesEnabled: true,
          warmupSetsEnabled: true,
          circuitsSupersetsEnabled: false,
          timedIntervalsEnabled: true,
          cardioEnabled: true,
          stretchingEnabled: false,
          equipment: ['dumbbell', 'dumbbell', ' '],
          bodyweightOnly: false,
        },
        workouts: [
          {
            id: 'w_backup',
            name: 'Backup Workout',
            status: 'completed',
            source: 'manual',
            startedAt: 1000,
            completedAt: 1500,
          },
        ],
        workoutExercises: [
          {
            id: 'we_backup',
            workoutId: 'w_backup',
            exerciseId: EXERCISES[0].id,
            orderIndex: 0,
            isFocus: false,
            supersetGroup: null,
            targetSets: 3,
            targetReps: 10,
            targetWeightKg: null,
            restSeconds: 90,
          },
        ],
        exerciseSets: [
          {
            id: 's_backup',
            workoutExerciseId: 'we_backup',
            setIndex: 0,
            reps: -5,
            weightKg: 60,
            durationS: null,
            distanceM: null,
            incline: null,
            resistance: null,
            isWarmup: false,
            note: 'felt good',
            multiplier: 0,
            loggedAt: 1500,
          },
        ],
        bodyMetrics: [
          {
            id: 'bm_backup',
            loggedAt: 900,
            bodyweightKg: 82,
            bodyFatPct: 101,
            chestCm: null,
            waistCm: 84,
            hipsCm: null,
            armCm: null,
            thighCm: null,
            note: 'check-in',
          },
        ],
      },
    }
  }

  it('normalizes source-of-truth backup data and clamps unsafe values', () => {
    const backup = normalizeHypertrophyOSBackup(backupFixture())
    expect(backup.data.settings.defaultRestSeconds).toBe(3600)
    expect(backup.data.settings.bodyweightKg).toBe(1000)
    expect(backup.data.settings.onboardingCompletedAt).toBe(1234)
    expect(backup.data.planConfig.workoutsPerWeek).toBe(14)
    expect(backup.data.planConfig.sessionDurationMin).toBe(10)
    expect(backup.data.planConfig.timedIntervalsEnabled).toBe(true)
    expect(backup.data.planConfig.cardioEnabled).toBe(true)
    expect(backup.data.planConfig.stretchingEnabled).toBe(false)
    expect(backup.data.planConfig.equipment).toEqual(['dumbbell'])
    expect(backup.data.exerciseSets[0].reps).toBeNull()
    expect(backup.data.exerciseSets[0].multiplier).toBe(1)
    expect(backup.data.bodyMetrics[0].bodyFatPct).toBe(100)
  })

  it('fills newer plan flags when restoring older backups', () => {
    const fixture = backupFixture()
    delete (fixture.data.planConfig as Record<string, unknown>).timedIntervalsEnabled
    delete (fixture.data.planConfig as Record<string, unknown>).cardioEnabled
    delete (fixture.data.planConfig as Record<string, unknown>).stretchingEnabled

    const backup = normalizeHypertrophyOSBackup(fixture)

    expect(backup.data.planConfig.timedIntervalsEnabled).toBe(false)
    expect(backup.data.planConfig.cardioEnabled).toBe(false)
    expect(backup.data.planConfig.stretchingEnabled).toBe(false)
  })

  it('rejects backups with broken parent-child links', () => {
    const fixture = backupFixture()
    fixture.data.exerciseSets[0].workoutExerciseId = 'missing'
    expect(() => normalizeHypertrophyOSBackup(fixture)).toThrow(/missing workout exercise/i)
  })

  it('reports invalid JSON clearly', () => {
    expect(() => parseHypertrophyOSBackupJson('{nope')).toThrow(/not valid JSON/i)
  })

  // --- Templates (backup v2) ---
  function v2Fixture() {
    const f = backupFixture() as ReturnType<typeof backupFixture> & {
      version: number
      data: Record<string, unknown>
    }
    f.version = 2
    f.data.workoutTemplates = [
      {
        id: 'wt_1',
        name: 'Push Day',
        notes: null,
        source: 'from_workout',
        sourceWorkoutId: 'w_backup',
        programId: null,
        programOrderIndex: null,
        createdAt: 1000,
        updatedAt: 2000,
      },
    ]
    f.data.templateExercises = [
      {
        id: 'te_1',
        templateId: 'wt_1',
        exerciseId: EXERCISES[0].id,
        orderIndex: 0,
        isFocus: false,
        supersetGroup: null,
        targetSets: 3,
        targetReps: 10,
        targetWeightKg: -5, // hand-edited bad value; must sanitize to null
        restSeconds: 90,
      },
    ]
    return f
  }

  it('round-trips v2 templates and sanitizes prescription fields like a workout exercise', () => {
    const backup = normalizeHypertrophyOSBackup(v2Fixture())
    expect(backup.data.workoutTemplates).toHaveLength(1)
    expect(backup.data.workoutTemplates[0].source).toBe('from_workout')
    expect(backup.data.workoutTemplates[0].sourceWorkoutId).toBe('w_backup')
    expect(backup.data.templateExercises).toHaveLength(1)
    expect(backup.data.templateExercises[0].targetWeightKg).toBeNull() // -5 sanitized
  })

  it('restores v1 files (no template arrays) with empty templates', () => {
    const backup = normalizeHypertrophyOSBackup(backupFixture()) // version 1, no template keys
    expect(backup.data.workoutTemplates).toEqual([])
    expect(backup.data.templateExercises).toEqual([])
  })

  it('rejects an unsupported backup version', () => {
    const f = v2Fixture()
    f.version = 3
    expect(() => normalizeHypertrophyOSBackup(f)).toThrow(/unsupported.*version/i)
  })

  it('rejects an orphan template exercise', () => {
    const f = v2Fixture()
    ;(f.data.templateExercises as { templateId: string }[])[0].templateId = 'missing'
    expect(() => normalizeHypertrophyOSBackup(f)).toThrow(/missing template/i)
  })
})
