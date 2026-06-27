import { describe, it, expect } from 'vitest'
import {
  buildBodyMetricRecord,
  buildImportRecords,
  normalizeBodyMetricPatch,
  normalizeHypertrophyOSBackup,
  parseHypertrophyOSBackupJson,
} from './operations'
import { EXERCISES } from './content'
import type { GroupedSession, ParsedSetRow } from '../lib/csv'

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
})
