import { describe, it, expect } from 'vitest'
import {
  parseWorkoutCsv,
  parseWorkoutCsvWithStats,
  toWorkoutCsv,
  parseExportDate,
  groupRowsIntoSessions,
  type ParsedSetRow,
} from './csv'

/** Build a row directly so we can test export-time guards on values the parser
 *  would otherwise trim (e.g. a leading space before a formula). */
const mkRow = (note: string): ParsedSetRow => ({
  date: '2026-06-23 23:00:45 +0000',
  loggedAt: 1,
  exercise: 'Bench',
  reps: 5,
  weightKg: 60,
  durationS: 0,
  distanceM: 0,
  incline: 0,
  resistance: 0,
  isWarmup: false,
  note,
  multiplier: 1,
})

const SAMPLE = `Date,Exercise,Reps,Weight(kg),Duration(s),Distance(m),Incline,Resistance,isWarmup,Note,multiplier
2026-06-23 23:00:45 +0000,Dumbbell Incline Bench Press, 10,20.41,0.0,0.0,0.0,0.0,true,, 2.0
2026-06-23 23:10:00 +0000,Dumbbell Incline Bench Press, 8,27.21,0.0,0.0,0.0,0.0,false, felt strong, 2.0
2026-06-22 18:00:00 +0000,Barbell Squat, 5,100,0.0,0.0,0.0,0.0,false,, 1.0`

describe('csv', () => {
  it('parses the export format including leading-space values', () => {
    const rows = parseWorkoutCsv(SAMPLE)
    expect(rows).toHaveLength(3)
    expect(rows[0].exercise).toBe('Dumbbell Incline Bench Press')
    expect(rows[0].reps).toBe(10)
    expect(rows[0].weightKg).toBeCloseTo(20.41, 2)
    expect(rows[0].isWarmup).toBe(true)
    expect(rows[0].multiplier).toBe(2)
    expect(rows[1].note).toBe('felt strong')
  })

  it('parses exported timezone dates', () => {
    const ms = parseExportDate('2026-06-23 23:00:45 +0000')
    expect(ms).not.toBeNull()
    expect(new Date(ms!).toISOString()).toBe('2026-06-23T23:00:45.000Z')
  })

  it('returns null for unparseable dates (not epoch 0)', () => {
    expect(parseExportDate('not a date')).toBeNull()
    expect(parseExportDate('')).toBeNull()
  })

  it('rejects non-numeric / hex / negative numeric fields', () => {
    const csv = `Date,Exercise,Reps,Weight(kg),Duration(s),Distance(m),Incline,Resistance,isWarmup,Note,multiplier
2026-06-23 23:00:45 +0000,Bench, 12k,0xFF,0.0,0.0,0.0,0.0,false,, -3.0`
    const rows = parseWorkoutCsv(csv)
    expect(rows).toHaveLength(1)
    expect(rows[0].reps).toBeNull() // "12k" rejected
    expect(rows[0].weightKg).toBeNull() // "0xFF" not coerced to 255
    expect(rows[0].multiplier).toBe(1) // negative multiplier falls back to 1
  })

  it('skips rows with unparseable dates and reports the count', () => {
    const csv = `Date,Exercise,Reps,Weight(kg),Duration(s),Distance(m),Incline,Resistance,isWarmup,Note,multiplier
2026-06-23 23:00:45 +0000,Bench, 5,60,0,0,0,0,false,, 1
garbage-date,Bench, 5,60,0,0,0,0,false,, 1`
    const { rows, rowsSkipped } = parseWorkoutCsvWithStats(csv)
    expect(rows).toHaveLength(1)
    expect(rowsSkipped).toBe(1)
  })

  it('neutralizes spreadsheet formula injection on export', () => {
    const rows = parseWorkoutCsv(
      `Date,Exercise,Reps,Weight(kg),Duration(s),Distance(m),Incline,Resistance,isWarmup,Note,multiplier
2026-06-23 23:00:45 +0000,Bench, 5,60,0,0,0,0,false,=1+1, 1`,
    )
    const out = toWorkoutCsv(rows)
    expect(out).toContain("'=1+1") // leading apostrophe guard
    expect(out).not.toMatch(/,=1\+1,/) // raw formula must not survive
  })

  it('round-trips through serialize/parse', () => {
    const rows = parseWorkoutCsv(SAMPLE)
    const reparsed = parseWorkoutCsv(toWorkoutCsv(rows))
    expect(reparsed.map((r) => r.exercise)).toEqual(rows.map((r) => r.exercise))
    expect(reparsed[1].note).toBe('felt strong')
  })

  it('groups rows into per-day sessions bucketed by exercise', () => {
    const sessions = groupRowsIntoSessions(parseWorkoutCsv(SAMPLE))
    expect(sessions).toHaveLength(2) // two distinct days
    // newest day first
    expect(sessions[0].exercises[0].name).toBe('Dumbbell Incline Bench Press')
    expect(sessions[0].exercises[0].rows).toHaveLength(2)
  })

  it('neutralizes formula injection hidden behind leading whitespace and via | @ %', () => {
    const out = toWorkoutCsv([mkRow(' =1+1'), mkRow('|2+2'), mkRow('@SUM(A1)'), mkRow('%bad')])
    expect(out).toContain("' =1+1") // leading-space formula still guarded
    expect(out).not.toMatch(/, =1\+1,/) // raw unguarded leading-space formula must not survive
    expect(out).toContain("'|2+2") // DDE pipe
    expect(out).toContain("'@SUM(A1)")
    expect(out).toContain("'%bad")
  })

  it('rejects bare year-like date tokens but accepts ISO and slash dates', () => {
    expect(parseExportDate('1970')).toBeNull()
    expect(parseExportDate('70')).toBeNull()
    expect(parseExportDate('0')).toBeNull()
    expect(parseExportDate('06/23/2026 10:00:00')).not.toBeNull()
    expect(parseExportDate('2026-06-23 23:00:45 +0000')).not.toBeNull()
  })
})
