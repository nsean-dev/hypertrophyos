import { describe, expect, it } from 'vitest'
import { applyExternalExerciseMatches, previewExternalWorkoutCsv } from './externalWorkoutCsv'

const STRONG = `Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE
2026-10-12 07:00:00,Push A,45m,Bench Press (Barbell),1,100,8,,,"steady, controlled",,8
2026-10-12 18:00:00,Legs,1h 5m,Barbell Squat,1,120,5,,,,,9`

const STRONGLIFTS_HEADER = [
  'Date (yyyy/mm/dd)', 'Start Time (h:mm)', 'Workout Name', 'Duration (hours)', 'Exercise',
  ...Array.from({ length: 5 }, (_, index) => [`Set ${index + 1} (KG)`, `Set ${index + 1} (Reps)`]).flat(),
].join(',')
const STRONGLIFTS = [
  STRONGLIFTS_HEADER,
  ['2026/10/03', '7:00 AM', 'A', '0.75', 'Bench Press (Barbell)', '80', '5', '80', '5', '', '', 'oops', '5', '', ''].join(','),
  ['2026/10/03', '7:00 AM', 'A', '0.75', 'Unknown Lift', '20', '10', '', '', '', '', '', '', '', ''].join(','),
  ['2026/02/30', '7:00 AM', 'A', '0.75', 'Bench Press (Barbell)', '90', '5', '', '', '', '', '', '', '', ''].join(','),
].join('\n')

const HEVY = `title,start_time,end_time,description,exercise_title,superset_id,exercise_notes,set_index,set_type,weight_lbs,reps,distance_miles,duration_seconds,rpe
Push,"5 Jan 2026, 17:00","5 Jan 2026, 18:00",,Bench Press (Barbell),,,0,failure,225,5,,,10
Push,"5 Jan 2026, 17:00","5 Jan 2026, 18:00",,Mystery Lift,,,0,normal,20,10,,,
Push,"32 Jan 2026, 17:00","32 Jan 2026, 18:00",,Bench Press (Barbell),,,1,normal,100,8,,,`

const FITNOTES_HEADER = 'Date,Exercise,Category,Weight (kg),Weight (lbs),Reps,Distance,Distance Unit,Time,Notes,Kind'
const FITNOTES = [
  FITNOTES_HEADER,
  ['2026-10-01', 'Bench Press (Barbell)', 'Chest', '80', '', '8', '0', '', '', 'Paused', 'wr'].join(','),
  ['2026-10-01', 'Bench Press (Barbell)', 'Chest', '', '176.37', '6', '', '', '', 'Backoff', 'wr'].join(','),
  ['2026-10-02', '"Running, Treadmill"', 'Cardio', '', '', '', '5', 'km', '23:59', 'Easy', 'dt'].join(','),
  ['2026-10-02', 'Unknown Ride', 'Cardio', '', '', '', '3000', 'ft', '00:20:00', '', 'dt'].join(','),
  ['2026-10-02', 'Bench Press (Barbell)', 'Chest', '80', '500', '8', '', '', '', '', 'wr'].join(','),
].join('\n')

const FITNOTES_ANDROID_HEADER = 'Date,Exercise,Category,Weight,Weight Unit,Reps,Distance,Distance Unit,Time,Comment'
const FITNOTES_ANDROID = [
  FITNOTES_ANDROID_HEADER,
  ['2026-10-03', 'Bench Press (Barbell)', 'Chest', '80', 'kg', '8', '', '', '', 'Main set'].join(','),
  ['2026-10-03', 'Bench Press (Barbell)', 'Chest', '176.37', 'lbs', '6', '', '', '', 'Backoff'].join(','),
  ['2026-10-03', 'Bench Press (Barbell)', 'Chest', '0', '', '10', '', '', '', 'Bodyweight'].join(','),
  ['2026-10-04', '"Running, Treadmill"', 'Cardio', '', '', '', '3', 'mi', '30:00', 'Long run'].join(','),
  ['2026-10-04', 'Unknown Ride', 'Cardio', '', '', '', '5', 'km', '20:00', ''].join(','),
  ['2026-10-04', 'Bench Press (Barbell)', 'Chest', '100', '', '5', '', '', '', ''].join(','),
  ['2026-10-04', 'Bench Press (Barbell)', 'Chest', '100', 'unknown', '5', '', '', '', ''].join(','),
  ['2026-10-04', '"Running, Treadmill"', 'Cardio', '', '', '', '2', 'km', '00:99', ''].join(','),
].join('\n')

const FITBOD_HEADER = 'Date,Exercise,Reps,Weight(kg),Duration(s),Distance(m),Incline,Resistance,isWarmup,Note,multiplier'
const FITBOD = [
  FITBOD_HEADER,
  '2026-10-03 07:00:00 +0000,Bench Press (Barbell),5,20.41168092460379,0.0,0.0,0.0,0.0,true,Warmup,1.0',
  '2026-10-03 07:01:00 +0000,Bench Press (Barbell),8,40,0.0,0.0,0.0,0.0,false,Working set,2.0',
  '2026-10-04 08:00:00 +0000,"Running, Treadmill",0,0,1800,5000,2.5,4,false,Easy,1.0',
  '2026-10-04 08:05:00 +0000,Unknown Lift,8,20,0,0,0,0,false,,1',
  '2026-10-04 08:06:00 +0000,Bench Press (Barbell),8,100,0,0,0,0,false,,0',
  '2026-02-30 08:07:00 +0000,Bench Press (Barbell),8,100,0,0,0,0,false,,1',
].join('\n')

describe('external workout CSV preview', () => {
  it('keeps two Strong workouts on the same day separate and converts selected weight units', () => {
    const kg = previewExternalWorkoutCsv(STRONG)
    expect(kg).toMatchObject({ source: 'Strong', setsFound: 2, matchedSets: 2, rowsSkipped: 0, needsStrongWeightUnit: true })
    expect(kg.sessions).toHaveLength(2)
    expect(kg.sessions.map((session) => session.name)).toEqual(['Legs', 'Push A'])
    expect(kg.sessions[1].completedAt! - kg.sessions[1].loggedAt).toBe(45 * 60_000)
    expect(kg.sessions[1].exercises[0].rows[0]).toMatchObject({ weightKg: 100, note: 'steady, controlled', rir: 2 })

    const lb = previewExternalWorkoutCsv(STRONG, 'lb')
    expect(lb.sessions[1].exercises[0].rows[0].weightKg).toBeCloseTo(45.359237, 6)
  })

  it('unpacks StrongLifts numbered sets and reviews malformed entries before import', () => {
    const preview = previewExternalWorkoutCsv(STRONGLIFTS)
    expect(preview).toMatchObject({
      source: 'StrongLifts', setsFound: 3, matchedSets: 2,
      rowsSkipped: 2, needsStrongWeightUnit: false,
    })
    expect(preview.sessions).toHaveLength(1)
    expect(preview.unmatchedExercises).toEqual(['Unknown Lift'])
    expect(preview.sessions[0].name).toBe('A')
    expect(preview.sessions[0].completedAt! - preview.sessions[0].loggedAt).toBe(45 * 60_000)
    expect(preview.sessions[0].exercises[0].rows.map((row) => [row.reps, row.weightKg])).toEqual([[5, 80], [5, 80]])
    expect(new Date(preview.sessions[0].loggedAt).getHours()).toBe(7)
  })

  it('converts StrongLifts pounds and accepts numbered sets beyond five', () => {
    const csv = [
      'Date (yyyy/mm/dd),Start Time (h:mm),Workout Name,Duration (hours),Exercise,Set 1 (LBS),Set 1 (Reps),Set 6 (LBS),Set 6 (Reps)',
      '2026/10/03,12:30 PM,B,1,Bench Press (Barbell),176.37,5,176.37,3',
    ].join('\n')
    const preview = previewExternalWorkoutCsv(csv)
    expect(preview).toMatchObject({ source: 'StrongLifts', setsFound: 2, rowsSkipped: 0 })
    expect(preview.sessions[0].exercises[0].rows.map((row) => row.weightKg))
      .toEqual([expect.closeTo(80, 2), expect.closeTo(80, 2)])
    expect(new Date(preview.sessions[0].loggedAt).getHours()).toBe(12)
    expect(() => previewExternalWorkoutCsv(csv.replace('2026/10/03', '2026/02/30')))
      .toThrow(/No valid workout sets/)
  })

  it('counts one malformed StrongLifts set once when its exercise has no other valid sets', () => {
    const csv = [
      'Date (yyyy/mm/dd),Start Time (h:mm),Workout Name,Exercise,Set 1 (KG),Set 1 (Reps)',
      '2026/10/03,7:00 AM,A,Bench Press (Barbell),80,5',
      '2026/10/03,7:00 AM,A,Unknown Lift,80,invalid',
    ].join('\n')
    expect(previewExternalWorkoutCsv(csv)).toMatchObject({ setsFound: 1, rowsSkipped: 1 })
  })

  it('reads Hevy pounds, failure sets, and explicit unmatched names while skipping invalid dates', () => {
    const preview = previewExternalWorkoutCsv(HEVY)
    expect(preview).toMatchObject({ source: 'Hevy', setsFound: 2, matchedSets: 1, rowsSkipped: 1 })
    expect(preview.unmatchedExercises).toEqual(['Mystery Lift'])
    expect(preview.sessions).toHaveLength(1)
    const set = preview.sessions[0].exercises[0].rows[0]
    expect(set.weightKg).toBeCloseTo(102.05828325, 5)
    expect(set).toMatchObject({ setType: 'amrap', hitFailure: true, rir: 0 })
  })

  it('previews Fitbod sets with warm-up, multiplier, cardio, and malformed-row review', () => {
    const preview = previewExternalWorkoutCsv(FITBOD)
    expect(preview).toMatchObject({
      source: 'Fitbod', setsFound: 4, matchedSets: 3,
      rowsSkipped: 2, needsStrongWeightUnit: false,
    })
    expect(preview.sessions.map((session) => session.name)).toEqual(['Fitbod Workout', 'Fitbod Workout'])
    expect(preview.unmatchedExercises).toEqual(['Unknown Lift'])
    expect(preview.sessions[0].exercises[0].rows[0]).toMatchObject({
      reps: 0, durationS: 1800, distanceM: 5000, incline: 2.5, resistance: 4,
      setType: 'timed', note: 'Easy',
    })
    expect(preview.sessions[1].exercises[0].rows).toMatchObject([
      { weightKg: 20.41168092460379, isWarmup: true, setType: 'warmup', multiplier: 1 },
      { weightKg: 40, isWarmup: false, setType: 'normal', multiplier: 2 },
    ])
    expect(preview.sessions[1].completedAt! - preview.sessions[1].loggedAt).toBe(60_000)
  })

  it('honors a labeled Strong weight column over the fallback unit selection', () => {
    const labeledKg = STRONG.replace('Set Order,Weight,Reps', 'Set Order,Weight (kg),Reps')
    const labeledLb = STRONG.replace('Set Order,Weight,Reps', 'Set Order,Weight (lbs),Reps')
    expect(previewExternalWorkoutCsv(labeledKg, 'lb').needsStrongWeightUnit).toBe(false)
    expect(previewExternalWorkoutCsv(labeledKg, 'lb').sessions[1].exercises[0].rows[0].weightKg).toBe(100)
    expect(previewExternalWorkoutCsv(labeledLb, 'kg').sessions[1].exercises[0].rows[0].weightKg)
      .toBeCloseTo(45.359237, 6)
  })

  it('previews FitNotes iOS sets by day with kg, lb, distance, time, and unmatched names', () => {
    const preview = previewExternalWorkoutCsv(FITNOTES)
    expect(preview).toMatchObject({
      source: 'FitNotes iOS', setsFound: 4, matchedSets: 3,
      rowsSkipped: 1, needsStrongWeightUnit: false,
    })
    expect(preview.sessions).toHaveLength(2)
    expect(preview.unmatchedExercises).toEqual(['Unknown Ride'])
    expect(preview.sessions[0].exercises[0].rows[0]).toMatchObject({
      durationS: 1439, distanceM: 5000, setType: 'timed', note: 'Easy',
    })
    expect(preview.sessions[0].exercises[1].rows[0].distanceM).toBeCloseTo(914.4)
    expect(preview.sessions[1].exercises[0].rows.map((row) => row.weightKg)).toEqual([
      80, expect.closeTo(79.999, 2),
    ])
  })

  it('previews FitNotes Android row units, notes, and cardio while rejecting ambiguous units', () => {
    const preview = previewExternalWorkoutCsv(FITNOTES_ANDROID)
    expect(preview).toMatchObject({
      source: 'FitNotes Android', setsFound: 5, matchedSets: 4,
      rowsSkipped: 3, needsStrongWeightUnit: false,
    })
    expect(preview.sessions).toHaveLength(2)
    expect(preview.unmatchedExercises).toEqual(['Unknown Ride'])
    expect(preview.sessions[0].exercises[0].rows[0]).toMatchObject({
      distanceM: expect.closeTo(4828.032), durationS: 1800, note: 'Long run', setType: 'timed',
    })
    expect(preview.sessions[1].exercises[0].rows.map((row) => row.weightKg)).toEqual([
      80, expect.closeTo(79.999, 2), null,
    ])
    expect(preview.sessions[1].exercises[0].rows[0].note).toBe('Main set')
  })

  it('accepts a FitNotes Android export without the optional Comment column', () => {
    const csv = [
      FITNOTES_ANDROID_HEADER.replace(',Comment', ''),
      '2026-10-03,Bench Press (Barbell),Chest,80,kg,8,,,',
    ].join('\n')
    expect(previewExternalWorkoutCsv(csv)).toMatchObject({ source: 'FitNotes Android', setsFound: 1, rowsSkipped: 0 })
  })

  it('converts a FitNotes Android weight explicitly labeled in stone', () => {
    const csv = [FITNOTES_ANDROID_HEADER, '2026-10-03,Bench Press (Barbell),Chest,10,st,8,,,,'].join('\n')
    const preview = previewExternalWorkoutCsv(csv)
    expect(preview.sessions[0].exercises[0].rows[0].weightKg).toBeCloseTo(63.5029318, 6)
  })

  it('counts an explicit exercise choice while retaining the source name and set values', () => {
    const original = previewExternalWorkoutCsv(FITNOTES)
    const mapped = applyExternalExerciseMatches(original, new Map([['Unknown Ride', 'Bicycling_Stationary']]))
    expect(original.unmatchedExercises).toEqual(['Unknown Ride'])
    expect(original.matchedSets).toBe(3)
    expect(mapped.unmatchedExercises).toEqual([])
    expect(mapped.matchedSets).toBe(4)
    expect(mapped.sessions[0].exercises[1]).toMatchObject({ name: 'Unknown Ride', exerciseId: 'Bicycling_Stationary' })
    expect(mapped.sessions[0].exercises[1].rows[0]).toMatchObject({
      exercise: 'Unknown Ride', exerciseId: 'Bicycling_Stationary', durationS: 1200,
    })
    expect(() => applyExternalExerciseMatches(original, new Map([['Not in file', 'Bicycling_Stationary']])))
      .toThrow(/not waiting for a match/)
    expect(() => applyExternalExerciseMatches(original, new Map([['Unknown Ride', 'missing-id']])))
      .toThrow(/no longer in the library/)
  })

  it('keeps weight and time together and rejects invalid FitNotes iOS times', () => {
    const weightAndTime = [
      FITNOTES_HEADER,
      ['2026-10-03', 'Bench Press (Barbell)', 'Chest', '20', '', '', '', '', '01:30', '', 'wt'].join(','),
    ].join('\n')
    expect(previewExternalWorkoutCsv(weightAndTime).sessions[0].exercises[0].rows[0])
      .toMatchObject({ weightKg: 20, durationS: 90, setType: 'normal' })
    expect(() => previewExternalWorkoutCsv(weightAndTime.replace('01:30', '01:99')))
      .toThrow(/No valid workout sets/)
    expect(() => previewExternalWorkoutCsv(weightAndTime.replace(',wt', ',wr')))
      .toThrow(/No valid workout sets/)
  })

  it('rejects unknown formats and files with no valid logged set', () => {
    expect(() => previewExternalWorkoutCsv('Date,Exercise,Reps\n2026-10-12,Bench,8')).toThrow(/not a recognized Strong, StrongLifts, Hevy, Fitbod, or FitNotes/i)
    expect(() => previewExternalWorkoutCsv(`${FITBOD_HEADER},partialReps,setType,side\n2026-10-03 07:00:00 +0000,Bench,8,80,0,0,0,0,false,,1,0,normal,`))
      .toThrow(/not a recognized/i)
    expect(() => previewExternalWorkoutCsv('Date,Workout Name,Exercise Name,Set Order,Weight,Reps\n2026-10-12,Push,Bench,1,-100,8'))
      .toThrow(/no valid workout sets/i)
  })
})
