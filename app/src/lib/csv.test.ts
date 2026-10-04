import { describe, it, expect } from 'vitest'
import { formatExportDate, groupRowsIntoSessions, parseExportDate, parseWorkoutCsv, parseWorkoutCsvWithStats, toWorkoutCsv, unguardCsvField, type ParsedSetRow } from './csv'

/** Build a row directly so we can test export-time guards on values the parser
 *  would otherwise trim (e.g. a leading space before a formula). */
const mkRow = (note: string, overrides: Partial<ParsedSetRow> = {}): ParsedSetRow => ({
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
  ...overrides,
})

const mkSessionRow = (isoDate: string, exercise: string, reps: number): ParsedSetRow =>
  mkRow('', {
    date: isoDate,
    loggedAt: Date.parse(isoDate),
    exercise,
    reps,
    note: null,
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
    expect(rows[0].setType).toBe('warmup')
    expect(rows[0].multiplier).toBe(2)
    expect(rows[0].partialReps).toBeNull() // legacy 11-column rows default to null
    expect(rows[1].note).toBe('felt strong')
    expect(rows[1].setType).toBe('normal')
  })

  it('parses and round-trips the optional partial-reps column', () => {
    const csv = `Date,Exercise,Reps,Weight(kg),Duration(s),Distance(m),Incline,Resistance,isWarmup,Note,multiplier,partialReps
2026-06-23 23:00:45 +0000,Bench, 8,80,0,0,0,0,false,, 1, 2`
    const rows = parseWorkoutCsv(csv)
    expect(rows[0].partialReps).toBe(2)
    expect(parseWorkoutCsv(toWorkoutCsv(rows))[0].partialReps).toBe(2)
  })

  it('parses and round-trips current atomic set types while keeping legacy columns valid', () => {
    const csv = `Date,Exercise,Reps,Weight(kg),Duration(s),Distance(m),Incline,Resistance,isWarmup,Note,multiplier,partialReps,setType
2026-06-23 23:00:45 +0000,Bench, 8,80,0,0,0,0,false,, 1, 0, backoff
2026-06-23 23:10:00 +0000,Bench, 12,70,0,0,0,0,false,, 1, 0, amrap`
    const rows = parseWorkoutCsv(csv)
    expect(rows.map((row) => row.setType)).toEqual(['backoff', 'amrap'])
    expect(parseWorkoutCsv(toWorkoutCsv(rows)).map((row) => row.setType)).toEqual(['backoff', 'amrap'])
  })

  it('parses and round-trips the additive unilateral side column while keeping older exports valid', () => {
    const csv = `Date,Exercise,Reps,Weight(kg),Duration(s),Distance(m),Incline,Resistance,isWarmup,Note,multiplier,partialReps,setType,side
2026-06-23 23:00:45 +0000,Single Arm Press, 8,20,0,0,0,0,false,, 1, 0, normal, right`
    const rows = parseWorkoutCsv(csv)
    expect(rows[0].side).toBe('right')
    expect(parseWorkoutCsv(toWorkoutCsv(rows))[0].side).toBe('right')
    expect(parseWorkoutCsv(SAMPLE)[0].side).toBeNull()
    expect(toWorkoutCsv(rows).split('\n')[0]).toContain(',side')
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

  /*
   * The existing round-trip test above checks the exercise and note columns but never asserted
   * that the logged INSTANT survives, which is the column users would actually lose sleep over:
   * it is their training history's dates through an export/import cycle.
   *
   * `formatExportDate` writes an explicit UTC stamp (`YYYY-MM-DD HH:MM:SS +0000`) precisely so the
   * value is unambiguous. That matters because a bare `YYYY-MM-DD` is spec-mandated to parse as UTC
   * midnight, which renders as the PREVIOUS day for every user west of UTC - observed live at
   * UTC-7, where an imported `2026-08-20` session displayed as 8/19/2026. The app never emits that
   * ambiguous form; this pins that it never starts to.
   */
  it('preserves the logged instant exactly through serialize/parse', () => {
    // A non-midnight instant on purpose: UTC midnight would survive even a bare-date format,
    // so testing with it would make this assertion unable to fail.
    const loggedAt = Date.parse('2026-08-20T14:37:05Z')
    const row = mkRow('', { date: formatExportDate(loggedAt), loggedAt })

    const reparsed = parseWorkoutCsv(toWorkoutCsv([row]))

    expect(reparsed).toHaveLength(1)
    expect(reparsed[0].loggedAt).toBe(loggedAt)
  })

  it('writes an unambiguous UTC stamp rather than a bare date', () => {
    // A bare `2026-08-20` would parse as UTC midnight and display a day early west of UTC.
    const serialized = formatExportDate(Date.parse('2026-08-20T00:00:00Z'))
    expect(serialized).toBe('2026-08-20 00:00:00 +0000')
    expect(serialized).not.toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('round-trips embedded commas and escaped quotes in free-text fields', () => {
    const row = mkRow('Keep "chest up", then pause', {
      exercise: 'Cable, "high-row"',
      date: '2026-08-14 12:00:00 +0000',
      loggedAt: Date.parse('2026-08-14T12:00:00Z'),
    })
    const csv = toWorkoutCsv([row])

    expect(csv).toContain('"Cable, ""high-row"""')
    expect(csv).toContain('"Keep ""chest up"", then pause"')
    expect(parseWorkoutCsv(csv)[0]).toMatchObject({
      exercise: row.exercise,
      note: row.note,
    })
  })

  it('round-trips multiline free-text fields without merging adjacent set rows', () => {
    const rows = [
      mkRow('Top set\nBack-off "set"'),
      mkRow('Right side\r\nLeft side', {
        exercise: 'Cable Fly',
        date: '2026-08-14 12:05:00 +0000',
        loggedAt: Date.parse('2026-08-14T12:05:00Z'),
      }),
      mkRow('Final set', {
        exercise: 'Cable Fly',
        date: '2026-08-14 12:10:00 +0000',
        loggedAt: Date.parse('2026-08-14T12:10:00Z'),
      }),
    ]
    const csv = toWorkoutCsv(rows)

    expect(csv).toContain('"Top set\nBack-off ""set"""')
    expect(csv).toContain('"Right side\r\nLeft side"')
    const parsed = parseWorkoutCsvWithStats(csv)
    expect(parsed.rowsSkipped).toBe(0)
    expect(parsed.rows).toHaveLength(3)
    expect(parsed.rows.map(({ exercise, note }) => ({ exercise, note }))).toEqual(
      rows.map(({ exercise, note }) => ({ exercise, note })),
    )
  })

  it('parses empty optional fields without losing legacy column compatibility', () => {
    const csv = [
      'Date,Exercise,Reps,Weight(kg),Duration(s),Distance(m),Incline,Resistance,isWarmup,Note,multiplier',
      ['2026-08-14 12:00:00 +0000', 'Bench', '', '', '', '', '', '', 'false', '', '1'].join(','),
    ].join('\n')
    const [row] = parseWorkoutCsv(csv)

    expect(row).toMatchObject({
      exercise: 'Bench',
      reps: null,
      weightKg: null,
      durationS: null,
      distanceM: null,
      incline: null,
      resistance: null,
      isWarmup: false,
      note: null,
      multiplier: 1,
      partialReps: null,
      setType: 'normal',
      side: null,
    })
    expect(parseWorkoutCsv(toWorkoutCsv([row]))[0]).toMatchObject({
      reps: null,
      weightKg: null,
      note: null,
      partialReps: null,
      side: null,
    })
  })

  it('groups rows into per-day sessions bucketed by exercise', () => {
    const sessions = groupRowsIntoSessions(parseWorkoutCsv(SAMPLE))
    expect(sessions).toHaveLength(2) // two distinct days
    // newest day first
    expect(sessions[0].exercises[0].name).toBe('Dumbbell Incline Bench Press')
    expect(sessions[0].exercises[0].rows).toHaveLength(2)
  })

  it('groups interleaved days deterministically by newest session and first-seen exercise', () => {
    const rows = [
      mkSessionRow('2026-08-13T12:00:00Z', 'Bench Press', 8),
      mkSessionRow('2026-08-14T08:00:00Z', 'Barbell Row', 10),
      mkSessionRow('2026-08-13T13:00:00Z', 'Barbell Squat', 5),
      mkSessionRow('2026-08-14T09:00:00Z', 'Bench Press', 9),
      mkSessionRow('2026-08-14T10:00:00Z', 'Barbell Row', 8),
    ]
    const sessions = groupRowsIntoSessions(rows)

    expect(sessions.map(({ dayKey, loggedAt }) => ({ dayKey, loggedAt }))).toEqual([
      { dayKey: '2026-08-14', loggedAt: Date.parse('2026-08-14T08:00:00Z') },
      { dayKey: '2026-08-13', loggedAt: Date.parse('2026-08-13T12:00:00Z') },
    ])
    expect(sessions[0].exercises.map(({ name, rows: groupedRows }) => [
      name,
      groupedRows.map((groupedRow) => groupedRow.reps),
    ])).toEqual([
      ['Barbell Row', [10, 8]],
      ['Bench Press', [9]],
    ])
    expect(sessions[1].exercises.map(({ name, rows: groupedRows }) => [
      name,
      groupedRows.map((groupedRow) => groupedRow.reps),
    ])).toEqual([
      ['Bench Press', [8]],
      ['Barbell Squat', [5]],
    ])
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

describe('CSV round-trip is lossless for guarded free text', () => {
  // Export prefixes an apostrophe to neutralize spreadsheet formula injection. Import must
  // reverse that, or the export -> import cycle silently rewrites the user's own notes:
  // "-5kg from last week" came back as "'-5kg from last week", permanently.
  function roundTrip(note: string, exercise = 'Bench Press') {
    return parseWorkoutCsv(
      toWorkoutCsv([
        {
          date: '2026-07-27 10:00:00 +0000',
          loggedAt: Date.parse('2026-07-27T10:00:00Z'),
          exercise,
          reps: 8,
          weightKg: 80,
          durationS: 0,
          distanceM: 0,
          incline: 0,
          resistance: 0,
          isWarmup: false,
          note,
          multiplier: 1,
        },
      ]),
    )[0]
  }

  it.each([
    ['-5kg from last week'],
    ['- felt strong'],
    ['+10 reps vs last time'],
    ['=PR attempt'],
    ['@ the new gym'],
    ['% bodyweight only'],
  ])('round-trips a note beginning with a formula trigger: %s', (note) => {
    expect(roundTrip(note).note).toBe(note)
  })

  it('still guards the formula on the wire, so the CSV file stays safe in Excel', () => {
    const csv = toWorkoutCsv([
      {
        date: '2026-07-27 10:00:00 +0000',
        loggedAt: Date.parse('2026-07-27T10:00:00Z'),
        exercise: 'Bench Press',
        reps: 8, weightKg: 80, durationS: 0, distanceM: 0, incline: 0, resistance: 0,
        isWarmup: false, note: '=1+1', multiplier: 1,
      },
    ])
    expect(csv).toContain("'=1+1")
    expect(csv).not.toMatch(/,=1\+1,/)
  })

  it('does not eat an apostrophe the user actually wrote', () => {
    expect(roundTrip("'til failure").note).toBe("'til failure")
  })

  it('does not eat a user apostrophe on a field that also needed quoting', () => {
    // The un-guard must test DANGER, not csvField's output: "a,b" is quoted for the comma but
    // was never guarded, so this apostrophe belongs to the user.
    expect(roundTrip("'a,b").note).toBe("'a,b")
  })

  it('round-trips a guarded exercise name too', () => {
    expect(roundTrip('ok', '-Barbell Row').exercise).toBe('-Barbell Row')
  })
})

/*
 * `unguardCsvField` runs on every imported exercise name and note, and no test named it.
 *
 * It exists because the export guard is not free: a note of "-5kg from last week" must export as
 * "'-5kg..." so a spreadsheet keeps it literal rather than evaluating it, and must come back
 * WITHOUT that apostrophe. CSV export/import is the documented data-ownership round trip, so an
 * apostrophe baked in on every re-import quietly corrupts the one flow that exists to be
 * trustworthy.
 *
 * These go through the real `toWorkoutCsv` -> `parseWorkoutCsv` path rather than calling the guard
 * directly, because that is the pairing that has to hold.
 */
describe('csv injection guard round trip', () => {
  const roundTripNote = (note: string): string | null =>
    parseWorkoutCsv(toWorkoutCsv([mkRow(note)]))[0].note

  // Every character that triggers guarding, asserted individually so adding one without a test is
  // visible. These are all ordinary things a lifter writes.
  it.each([
    ['=1+1 sets'],
    ['+10 reps'],
    ['-5kg from last week'],
    ['@ the new gym'],
    ['|pipe start'],
    ['%1 rep short'],
  ])('brings %s back exactly as written', (note) => {
    expect(roundTripNote(note)).toBe(note)
  })

  it('guards a formula hidden behind leading whitespace', () => {
    /*
     * The guard skips leading whitespace before looking for a trigger, so " =1+1" is still guarded
     * on the way out - a spreadsheet ignores that space too, which is exactly why the skip exists.
     *
     * On the way back the note returns as "=1+1", not " =1+1": the parser trims free-text fields
     * (see `mkRow`'s comment). That trimming is deliberate and unrelated to the guard; what matters
     * here is that the apostrophe is removed rather than baked into the note.
     */
    expect(toWorkoutCsv([mkRow(' =1+1')])).toContain("' =1+1")
    expect(roundTripNote(' =1+1')).toBe('=1+1')
  })

  it('leaves an apostrophe the lifter actually typed alone', () => {
    // "til failure" needs no guard, so the apostrophe in front of it is the user's own character
    // and stripping it would edit their note.
    expect(unguardCsvField("'til failure")).toBe("'til failure")
    expect(roundTripNote("'til failure")).toBe("'til failure")
  })

  it('leaves an apostrophe alone even when the field was quoted for a comma', () => {
    // Quoting for the comma is csvField's other job and is unrelated to the injection guard, so
    // "'a,b" must come back with its apostrophe.
    expect(roundTripNote("'a,b")).toBe("'a,b")
  })

  it('resolves the documented ambiguity in favour of the realistic note', () => {
    /*
     * The encoding is not injective, and the source says so: a literal "'=1+1" and a guarded "=1+1"
     * both serialize to "'=1+1", so no inverse can be perfect. The chosen resolution is to assume
     * the guard - because a lifter writing "=1+1" as a note is realistic and one writing "'=1+1"
     * with a deliberate leading apostrophe is not.
     *
     * Pinned so the trade-off is a decision on the record rather than an accident: this is the one
     * input the round trip does NOT preserve.
     */
    expect(unguardCsvField("'=1+1")).toBe('=1+1')
    expect(roundTripNote("'=1+1")).toBe('=1+1')
  })
})

describe('toWorkoutCsv number formatting', () => {
  it('rounds stored-kg float noise to six decimals', () => {
    const csv = toWorkoutCsv([{
      date: '2026-06-23 23:00:45 +0000', loggedAt: 0, exercise: 'Bench', reps: 8, weightKg: 47.62799999999999,
      durationS: null, distanceM: null, incline: null, resistance: null, isWarmup: false, note: null, multiplier: 1,
    }])
    expect(csv.split('\n')[1]).toContain(',8,47.628,0,0,0,0,')
  })
})
