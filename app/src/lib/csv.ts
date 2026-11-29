// Parse / serialize HypertrophyOS's portable workout CSV format. Columns:
// Date,Exercise,Reps,Weight(kg),Duration(s),Distance(m),Incline,Resistance,isWarmup,Note,multiplier,partialReps,setType,side
// Values in the real export carry leading spaces and dates look like
// "2026-06-23 23:00:45 +0000". This parser is tolerant of both.

import { parseFinite, parseNonNegative } from './num'
import { normalizeExerciseSetSide } from './laterality'
import { effectiveSetType, parseSetType } from './setType'
import type { ExerciseSetSide, SetType } from '../types'

export interface ParsedSetRow {
  date: string // raw date string from the file
  loggedAt: number // parsed epoch ms
  exercise: string
  /** Explicit library choice for an external name; never written to the portable CSV. */
  exerciseId?: string
  reps: number | null
  weightKg: number | null
  durationS: number | null
  distanceM: number | null
  incline: number | null
  resistance: number | null
  isWarmup: boolean
  note: string | null
  multiplier: number
  /** Optional count of additional partial reps; absent on legacy 11-column rows. */
  partialReps?: number | null
  /** Optional logged-set category; absent on legacy 11/12-column rows. */
  setType?: SetType | null
  /** Optional per-row side; absent on legacy 11/12/13-column rows. */
  side?: ExerciseSetSide | null
  /** External CSVs may carry exertion or an explicit failure marker. */
  rir?: number | null
  hitFailure?: boolean
}

export const CSV_HEADER =
  'Date,Exercise,Reps,Weight(kg),Duration(s),Distance(m),Incline,Resistance,isWarmup,Note,multiplier,partialReps,setType,side'

/**
 * Split CSV text into logical records. Newlines inside quoted fields belong to
 * the field, while CRLF/LF outside quotes terminate a record.
 */
export function splitCsvRecords(text: string): string[] {
  const records: string[] = []
  let cur = ''
  let inQuotes = false

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]

    if (ch === '"') {
      cur += ch
      if (inQuotes && text[i + 1] === '"') {
        cur += text[i + 1]
        i++
      } else {
        inQuotes = !inQuotes
      }
      continue
    }

    if (!inQuotes && (ch === '\n' || ch === '\r')) {
      if (cur.trim() !== '') records.push(cur)
      cur = ''
      if (ch === '\r' && text[i + 1] === '\n') i++
      continue
    }

    cur += ch
  }

  if (cur.trim() !== '') records.push(cur)
  return records
}

/** Split a single CSV line into fields, honoring double-quoted fields. */
export function splitCsvLine(line: string): string[] {
  const fields: string[] = []
  let cur = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        cur += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      fields.push(cur)
      cur = ''
    } else {
      cur += ch
    }
  }
  fields.push(cur)
  return fields
}

/** Finite decimal or null (rejects hex/NaN/Infinity/"12k"). */
const num = parseFinite
/** Finite, non-negative decimal or null (reps, weight, distance, duration). */
const nonNeg = parseNonNegative

/** Reject dates whose month/day pair is invalid instead of letting Date.parse normalize them. */
function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false
  if (month < 1 || month > 12 || day < 1) return false
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const daysInMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  return day <= daysInMonth[month - 1]
}

/**
 * Parse an exported date "2026-06-23 23:00:45 +0000" into epoch ms, or null
 * if unparseable. Returning null (not 0) lets the importer skip-and-count bad
 * rows instead of collapsing them all into a phantom 1970 session.
 */
export function parseExportDate(raw: string): number | null {
  const t = raw.trim()
  if (t === '') return null
  // Convert "YYYY-MM-DD HH:MM:SS +0000" -> ISO "YYYY-MM-DDTHH:MM:SS+00:00"
  const m = t.match(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}) ([+-]\d{2})(\d{2})$/)
  if (m) {
    const dateParts = m[1].match(/^(\d{4})-(\d{2})-(\d{2})$/)
    if (!dateParts || !isValidCalendarDate(Number(dateParts[1]), Number(dateParts[2]), Number(dateParts[3]))) {
      return null
    }
    const iso = `${m[1]}T${m[2]}${m[3]}:${m[4]}`
    const ms = Date.parse(iso)
    if (Number.isFinite(ms)) return ms
    return null
  }
  // Only trust the lenient Date.parse fallback when the string actually LOOKS like
  // a date (ISO YYYY-MM-DD or slash M/D/Y). Otherwise bare tokens like "1970",
  // "70", or "0" sneak through Date.parse into a phantom ~1970 session, uncounted.
  const isoDate = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?=$|[T\s])/)
  if (isoDate) {
    if (!isValidCalendarDate(Number(isoDate[1]), Number(isoDate[2]), Number(isoDate[3]))) return null
  } else {
    const slashDate = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?=$|[,\sT])/)
    if (!slashDate) return null
    const shortYear = slashDate[3].length === 2
    const rawYear = Number(slashDate[3])
    // Date.parse maps slash-form years 00–49 to 2000–2049 and 50–99 to 1950–1999.
    const year = shortYear ? (rawYear <= 49 ? 2000 + rawYear : 1900 + rawYear) : rawYear
    if (!isValidCalendarDate(year, Number(slashDate[1]), Number(slashDate[2]))) return null
  }

  const fallback = Date.parse(t)
  return Number.isFinite(fallback) ? fallback : null
}

/** Format epoch ms back to the export's "YYYY-MM-DD HH:MM:SS +0000" (UTC). */
export function formatExportDate(ms: number): string {
  const d = new Date(ms)
  const p = (n: number) => String(n).padStart(2, '0')
  return (
    `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ` +
    `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())} +0000`
  )
}

export interface ParseStats {
  rows: ParsedSetRow[]
  /** Rows dropped because of too few fields or an unparseable date. */
  rowsSkipped: number
}

/** Parse the export, also reporting how many rows were dropped (and why-by-count). */
export function parseWorkoutCsvWithStats(text: string): ParseStats {
  const records = splitCsvRecords(text)
  if (records.length === 0) return { rows: [], rowsSkipped: 0 }
  // Drop the header if present.
  const start = records[0].toLowerCase().startsWith('date,') ? 1 : 0
  const rows: ParsedSetRow[] = []
  let rowsSkipped = 0
  for (let i = start; i < records.length; i++) {
    const f = splitCsvLine(records[i])
    if (f.length < 11) {
      rowsSkipped++
      continue
    }
    const date = f[0].trim()
    const loggedAt = parseExportDate(date)
    if (loggedAt == null) {
      // Unparseable date: skip rather than silently bucket into a 1970 session.
      rowsSkipped++
      continue
    }
    const mult = nonNeg(f[10])
    const durationS = nonNeg(f[4])
    const isWarmup = f[8].trim().toLowerCase() === 'true'
    const importedSetType = f.length >= 13 ? parseSetType(f[12].trim().toLowerCase()) : null
    const setType = effectiveSetType({ setType: importedSetType, isWarmup, durationS })
    rows.push({
      date,
      loggedAt,
      exercise: unguardCsvField(f[1]).trim(),
      reps: nonNeg(f[2]),
      weightKg: nonNeg(f[3]),
      durationS,
      distanceM: nonNeg(f[5]),
      incline: num(f[6]), // incline can be negative (decline)
      resistance: nonNeg(f[7]),
      isWarmup: setType === 'warmup',
      note: unguardCsvField(f[9]).trim() === '' ? null : unguardCsvField(f[9]).trim(),
      multiplier: mult != null && mult > 0 ? mult : 1,
      partialReps: f.length >= 12 ? nonNeg(f[11]) : null,
      setType,
      side: f.length >= 14 ? normalizeExerciseSetSide(f[13].trim().toLowerCase()) : null,
    })
  }
  return { rows, rowsSkipped }
}

export function parseWorkoutCsv(text: string): ParsedSetRow[] {
  return parseWorkoutCsvWithStats(text).rows
}

/**
 * Serialize one CSV field, neutralizing spreadsheet formula injection. Excel and
 * Sheets ignore leading whitespace, so " =1+1", a leading newline/tab/VT/FF/NBSP
 * before a trigger, all still execute as formulas. We treat a field as dangerous
 * when a trigger char (= + - @ | %) appears after any run of leading whitespace or
 * control chars, OR when the field itself begins with a control char — and prefix
 * an apostrophe so the cell stays literal text. charCodeAt avoids embedding control
 * chars in a regex literal.
 */
function needsInjectionGuard(v: string): boolean {
  const TRIGGERS = '=+-@|%'
  let i = 0
  while (i < v.length) {
    const c = v.charCodeAt(i)
    if (c <= 0x20 || c === 0xa0) i++ // skip space/tab/CR/LF/VT/FF/NBSP and C0 controls
    else break
  }
  const firstCode = v.length > 0 ? v.charCodeAt(0) : -1
  const startsWithControl = firstCode >= 0 && firstCode < 0x20
  return (i < v.length && TRIGGERS.includes(v[i])) || startsWithControl
}

function csvField(v: string): string {
  const guarded = needsInjectionGuard(v) ? `'${v}` : v
  return /[",\n\r]/.test(guarded) ? `"${guarded.replace(/"/g, '""')}"` : guarded
}

/**
 * Inverse of csvField's injection guard, applied to free-text fields on import.
 *
 * Without this the export->import round trip is lossy: a note of "-5kg from last week" exports as
 * "'-5kg from last week" (correctly guarded so spreadsheets keep it literal) and re-imports with
 * the apostrophe permanently baked in. Notes beginning with - + = @ | % are ordinary user text
 * ("- felt strong", "+10 reps", "@ the new gym"), and CSV export/import is the documented
 * data-ownership round trip, so this quietly corrupted the flow that exists to be trustworthy.
 *
 * Strip the apostrophe ONLY when what follows would itself have been guarded, so a note the user
 * really wrote as "'til failure" survives. This deliberately tests DANGER rather than csvField's
 * output, because csvField also adds quoting for commas/newlines — so "'a,b" (real apostrophe,
 * quoted for its comma) must survive untouched too.
 *
 * The encoding is not injective: a literal "'=1+1" and a guarded "=1+1" both serialize to
 * "'=1+1", so no inverse can be perfect. This resolves that unavoidable ambiguity in favour of
 * the realistic case rather than the pathological one.
 */
export function unguardCsvField(v: string): string {
  if (!v.startsWith("'")) return v
  const rest = v.slice(1)
  return needsInjectionGuard(rest) ? rest : v
}

/**
 * Stored kg values are lb conversions (47.627999999 for 105 lb). Six decimals keeps the file
 * readable and stable while staying far below a gram, so import matching is unaffected.
 */
function csvNumber(v: number): string {
  return String(Number(v.toFixed(6)))
}

/** Serialize parsed rows back to the export CSV (round-trip compatible). */
export function toWorkoutCsv(rows: ParsedSetRow[]): string {
  const body = rows.map((r) =>
    [
      r.date,
      csvField(r.exercise),
      r.reps ?? '',
      r.weightKg == null ? '' : csvNumber(r.weightKg),
      csvNumber(r.durationS ?? 0),
      csvNumber(r.distanceM ?? 0),
      csvNumber(r.incline ?? 0),
      csvNumber(r.resistance ?? 0),
      r.isWarmup ? 'true' : 'false',
      csvField(r.note ?? ''),
      r.multiplier,
      r.partialReps ?? '',
      effectiveSetType(r),
      r.side ?? '',
    ].join(','),
  )
  return [CSV_HEADER, ...body].join('\n')
}

/** YYYY-MM-DD key for grouping sets into per-day sessions. */
export function dayKey(loggedAt: number): string {
  const d = new Date(loggedAt)
  const y = d.getFullYear()
  const mo = String(d.getMonth() + 1).padStart(2, '0')
  const da = String(d.getDate()).padStart(2, '0')
  return `${y}-${mo}-${da}`
}

export interface GroupedSession {
  dayKey: string
  loggedAt: number // earliest set time in the session
  name?: string // external exports retain their workout title
  completedAt?: number // external exports may include a session end time
  exercises: { name: string; exerciseId?: string; rows: ParsedSetRow[] }[]
}

/** Group flat rows into one session per calendar day, sets bucketed by exercise. */
export function groupRowsIntoSessions(rows: ParsedSetRow[]): GroupedSession[] {
  const byDay = new Map<string, ParsedSetRow[]>()
  for (const r of rows) {
    const key = dayKey(r.loggedAt)
    const arr = byDay.get(key)
    if (arr) arr.push(r)
    else byDay.set(key, [r])
  }
  const sessions: GroupedSession[] = []
  for (const [key, dayRows] of byDay) {
    const order: string[] = []
    const byExercise = new Map<string, ParsedSetRow[]>()
    for (const r of dayRows) {
      const arr = byExercise.get(r.exercise)
      if (arr) arr.push(r)
      else {
        byExercise.set(r.exercise, [r])
        order.push(r.exercise)
      }
    }
    sessions.push({
      dayKey: key,
      // reduce, not Math.min(...spread): a huge single-day bucket would blow the
      // argument-count limit and throw RangeError, aborting the whole import.
      loggedAt: dayRows.reduce((m, r) => Math.min(m, r.loggedAt), Infinity),
      exercises: order.map((name) => ({ name, rows: byExercise.get(name)! })),
    })
  }
  // newest first
  sessions.sort((a, b) => b.loggedAt - a.loggedAt)
  return sessions
}
