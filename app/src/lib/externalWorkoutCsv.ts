import { findExerciseByName, getExercise } from '../db/content'
import { dayKey, parseExportDate, splitCsvLine, splitCsvRecords, type GroupedSession, type ParsedSetRow } from './csv'
import { parseFinite, parseNonNegative } from './num'
import { lbToKg } from './units'

export type ExternalWorkoutSource = 'Strong' | 'StrongLifts' | 'Hevy' | 'Fitbod' | 'FitNotes iOS' | 'FitNotes Android'
export type StrongWeightUnit = 'kg' | 'lb'

export interface ExternalWorkoutPreview {
  source: ExternalWorkoutSource
  sessions: GroupedSession[]
  setsFound: number
  matchedSets: number
  unmatchedExercises: string[]
  rowsSkipped: number
  /** Strong's unlabeled Weight column uses the selected unit. */
  needsStrongWeightUnit: boolean
}

/** Explicit choices made while reviewing names that the library could not identify. */
export type ExternalExerciseMatches = ReadonlyMap<string, string>

/** Apply user-selected library ids without changing the parsed file or guessing a movement. */
export function applyExternalExerciseMatches(
  preview: ExternalWorkoutPreview,
  matches: ExternalExerciseMatches,
): ExternalWorkoutPreview {
  if (matches.size === 0) return preview
  const unresolved = new Set(preview.unmatchedExercises)
  const targetIds = new Map<string, string>()
  for (const [sourceName, exerciseId] of matches) {
    if (!unresolved.has(sourceName)) throw new Error(`Exercise name is not waiting for a match: ${sourceName}`)
    const target = getExercise(exerciseId)
    if (!target) throw new Error(`Selected exercise is no longer in the library: ${sourceName}`)
    targetIds.set(sourceName, target.id)
  }

  let newlyMatchedSets = 0
  const sessions = preview.sessions.map((session) => ({
    ...session,
    exercises: session.exercises.map((exercise) => {
      const exerciseId = targetIds.get(exercise.name)
      if (!exerciseId) return exercise
      newlyMatchedSets += exercise.rows.length
      return {
        ...exercise,
        exerciseId,
        rows: exercise.rows.map((row) => ({ ...row, exerciseId })),
      }
    }),
  }))
  return {
    ...preview,
    sessions,
    matchedSets: preview.matchedSets + newlyMatchedSets,
    unmatchedExercises: preview.unmatchedExercises.filter((name) => !matches.has(name)),
  }
}

const MAX_CSV_CHARACTERS = 20 * 1024 * 1024
const MAX_CSV_ROWS = 100_000
const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
}

function key(header: string): string {
  return header.replace(/^\uFEFF/, '').trim().toLowerCase().replace(/[^a-z0-9]/g, '')
}

function column(headers: Map<string, number>, ...names: string[]): number {
  for (const name of names) {
    const index = headers.get(name)
    if (index != null) return index
  }
  return -1
}

function cell(fields: string[], index: number): string {
  return index < 0 ? '' : (fields[index] ?? '').trim()
}

/** Hevy's display dates use English month names; numeric ISO/Strong dates use the existing parser. */
function externalDate(raw: string): number | null {
  const dateOnly = raw.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (dateOnly) {
    const year = Number(dateOnly[1])
    const month = Number(dateOnly[2])
    const day = Number(dateOnly[3])
    const date = new Date(year, month - 1, day, 12)
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
      ? date.getTime()
      : null
  }
  const parsed = parseExportDate(raw)
  if (parsed != null) return parsed
  const match = raw.trim().match(/^(\d{1,2})\s+([a-z]{3,})\s+(\d{4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?$/i)
  if (!match) return null
  const month = MONTHS[match[2].slice(0, 3).toLowerCase()]
  const day = Number(match[1])
  const year = Number(match[3])
  const minute = Number(match[5])
  const second = Number(match[6] ?? 0)
  const hour = Number(match[4])
  const clockHour = match[7]
    ? hour % 12 + (match[7].toLowerCase() === 'pm' ? 12 : 0)
    : hour
  if (!month || day < 1 || day > 31 || hour > (match[7] ? 12 : 23) || minute > 59 || second > 59) return null
  const date = new Date(year, month - 1, day, clockHour, minute, second)
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
    ? date.getTime()
    : null
}

function durationMs(raw: string): number | null {
  const duration = raw.trim().toLowerCase()
  if (!duration) return null
  const clock = duration.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/)
  if (clock) {
    const minutes = Number(clock[2])
    const seconds = Number(clock[3] ?? 0)
    if (minutes > 59 || seconds > 59) return null
    return ((Number(clock[1]) * 60 + minutes) * 60 + seconds) * 1000
  }
  const text = duration.match(/^(?:(\d+)h\s*)?(?:(\d+)m\s*)?(?:(\d+)s)?$/)
  if (!text || (!text[1] && !text[2] && !text[3])) return null
  return (Number(text[1] ?? 0) * 3600 + Number(text[2] ?? 0) * 60 + Number(text[3] ?? 0)) * 1000
}

function optionalNumber(raw: string): number | null | undefined {
  return raw === '' ? null : parseNonNegative(raw) ?? undefined
}

function distanceMeters(value: number | null, unit: string): number | null | undefined {
  if (value == null) return null
  switch (unit.toLowerCase()) {
    case 'km': case 'kilometer': case 'kilometers': return value * 1000
    case 'mi': case 'mile': case 'miles': return value * 1609.344
    case 'm': case 'meter': case 'meters': return value
    case 'cm': return value / 100
    case 'in': return value * 0.0254
    case 'ft': return value * 0.3048
    case 'yd': return value * 0.9144
    default: return undefined
  }
}

function weightKg(value: number | null, unit: string): number | null | undefined {
  if (value == null) return null
  switch (unit.toLowerCase()) {
    case 'kg': case 'kgs': case 'kilogram': case 'kilograms': return value
    case 'lb': case 'lbs': case 'pound': case 'pounds': return lbToKg(value)
    case 'st': case 'stone': case 'stones': return lbToKg(value * 14)
    default: return undefined
  }
}

/** StrongLifts exports a local YYYY/MM/DD date and a separate h:mm AM/PM clock. */
function strongLiftsDate(dateRaw: string, timeRaw: string): number | null {
  const date = dateRaw.trim().match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/)
  const time = timeRaw.trim().match(/^(\d{1,2}):(\d{2})\s*(am|pm)?$/i)
  if (!date || !time) return null
  const year = Number(date[1])
  const month = Number(date[2])
  const day = Number(date[3])
  const rawHour = Number(time[1])
  const minute = Number(time[2])
  if (month < 1 || month > 12 || day < 1 || day > 31 || minute > 59 ||
      rawHour > (time[3] ? 12 : 23) || (time[3] && rawHour < 1)) return null
  const hour = time[3] ? rawHour % 12 + (time[3].toLowerCase() === 'pm' ? 12 : 0) : rawHour
  const parsed = new Date(year, month - 1, day, hour, minute)
  return parsed.getFullYear() === year && parsed.getMonth() === month - 1 &&
    parsed.getDate() === day && parsed.getHours() === hour && parsed.getMinutes() === minute
    ? parsed.getTime() : null
}

function sourceFromHeaders(headers: Map<string, number>): ExternalWorkoutSource {
  if (['dateyyyymmdd', 'workoutname', 'exercise', 'set1reps']
    .every((name) => headers.has(name)) &&
    (headers.has('starttimehmm') || headers.has('starttimehhmm')) &&
    ['set1kg', 'set1lb', 'set1lbs'].some((name) => headers.has(name))) return 'StrongLifts'
  if (['date', 'exercise', 'category', 'weightkg', 'weightlbs', 'reps', 'distance', 'distanceunit', 'time', 'notes', 'kind']
    .every((name) => headers.has(name))) return 'FitNotes iOS'
  if (['date', 'exercise', 'category', 'weight', 'weightunit', 'reps', 'distance', 'distanceunit', 'time']
    .every((name) => headers.has(name))) return 'FitNotes Android'
  if (['date', 'exercise', 'reps', 'weightkg', 'durations', 'distancem', 'incline', 'resistance', 'iswarmup', 'note', 'multiplier']
    .every((name) => headers.has(name)) && !['partialreps', 'settype', 'side'].some((name) => headers.has(name))) return 'Fitbod'
  if (['title', 'starttime', 'exercisetitle', 'setindex'].every((name) => headers.has(name))) return 'Hevy'
  if (['date', 'workoutname', 'exercisename', 'setorder'].every((name) => headers.has(name))) return 'Strong'
  throw new Error('This is not a recognized Strong, StrongLifts, Hevy, Fitbod, or FitNotes workout CSV. Use the separate HypertrophyOS CSV import for this app’s exports.')
}

/** StrongLifts has one exercise per CSV row and numbered weight/rep column pairs. */
function previewStrongLifts(records: string[], headers: Map<string, number>, headerLength: number): ExternalWorkoutPreview {
  const setNumbers = [...headers.keys()]
    .map((name) => name.match(/^set(\d+)reps$/))
    .filter((match): match is RegExpMatchArray => match != null)
    .map((match) => Number(match[1]))
    .sort((a, b) => a - b)
  const orphanWeightColumn = [...headers.keys()].some((name) => {
    const match = name.match(/^set(\d+)(?:kg|lb|lbs)$/)
    return match != null && !headers.has(`set${match[1]}reps`)
  })
  if (orphanWeightColumn || setNumbers.length > 100 || setNumbers.some((set) => set < 1 ||
      column(headers, `set${set}kg`, `set${set}lb`, `set${set}lbs`) < 0)) {
    throw new Error('StrongLifts CSV has too many sets or a set without a labeled weight column.')
  }
  const sessions = new Map<string, GroupedSession>()
  const unmatched = new Set<string>()
  let rowsSkipped = 0
  let setsFound = 0
  let matchedSets = 0

  for (const record of records.slice(1)) {
    const fields = splitCsvLine(record)
    if (fields.length !== headerLength) { rowsSkipped++; continue }
    const dateRaw = cell(fields, column(headers, 'dateyyyymmdd'))
    const start = strongLiftsDate(dateRaw, cell(fields, column(headers, 'starttimehmm', 'starttimehhmm')))
    const name = cell(fields, column(headers, 'exercise'))
    const title = cell(fields, column(headers, 'workoutname')) || 'StrongLifts Workout'
    const durationRaw = cell(fields, column(headers, 'durationhours'))
    const hours = durationRaw ? parseNonNegative(durationRaw) : 0
    if (start == null || !name || name.length > 200 || title.length > 200 ||
        hours == null || hours > 24) { rowsSkipped++; continue }

    const rows: ParsedSetRow[] = []
    const skippedBefore = rowsSkipped
    for (const set of setNumbers) {
      const repsColumn = column(headers, `set${set}reps`)
      const kgColumn = column(headers, `set${set}kg`)
      const lbColumn = column(headers, `set${set}lb`, `set${set}lbs`)
      if (repsColumn < 0) continue
      const repsRaw = cell(fields, repsColumn)
      if (!repsRaw) continue // An unlogged, prescribed set is not a completed set.
      const reps = parseNonNegative(repsRaw)
      const kgRaw = cell(fields, kgColumn)
      const lbRaw = cell(fields, lbColumn)
      const kg = optionalNumber(kgRaw)
      const lb = optionalNumber(lbRaw)
      const convertedWeight = kgRaw ? kg : lbRaw && lb != null ? lbToKg(lb) : null
      if (reps == null || !Number.isInteger(reps) || reps < 1 || reps > 1000 ||
          kg === undefined || lb === undefined ||
          (kg != null && lb != null && Math.abs(kg - lbToKg(lb)) > 0.02) ||
          (convertedWeight != null && convertedWeight > 10_000)) {
        rowsSkipped++
        continue
      }
      rows.push({
        date: dateRaw, loggedAt: start, exercise: name, reps, weightKg: convertedWeight ?? null,
        durationS: null, distanceM: null, incline: null, resistance: null,
        isWarmup: false, note: null, multiplier: 1, setType: 'normal',
      })
    }
    if (rows.length === 0) {
      if (rowsSkipped === skippedBefore) rowsSkipped++
      continue
    }
    const end = start + Math.round(hours * 3_600_000)
    const sessionKey = `${start}|${end}|${title}`
    let session = sessions.get(sessionKey)
    if (!session) {
      session = { dayKey: dayKey(start), loggedAt: start, completedAt: end, name: title, exercises: [] }
      sessions.set(sessionKey, session)
    }
    let exercise = session.exercises.find((item) => item.name === name)
    if (!exercise) {
      exercise = { name, rows: [] }
      session.exercises.push(exercise)
    }
    exercise.rows.push(...rows)
    setsFound += rows.length
    if (findExerciseByName(name)) matchedSets += rows.length
    else unmatched.add(name)
  }
  if (setsFound === 0) throw new Error('No valid workout sets were found in this CSV.')
  return {
    source: 'StrongLifts', sessions: [...sessions.values()].sort((a, b) => b.loggedAt - a.loggedAt),
    setsFound, matchedSets, unmatchedExercises: [...unmatched].sort(), rowsSkipped,
    needsStrongWeightUnit: false,
  }
}

function previewFitbod(records: string[], headers: Map<string, number>, headerLength: number): ExternalWorkoutPreview {
  const sessions = new Map<string, GroupedSession>()
  const unmatched = new Set<string>()
  let rowsSkipped = 0
  let setsFound = 0
  let matchedSets = 0

  for (const record of records.slice(1)) {
    const fields = splitCsvLine(record)
    if (fields.length !== headerLength) { rowsSkipped++; continue }
    const dateRaw = cell(fields, column(headers, 'date'))
    const loggedAt = externalDate(dateRaw)
    const name = cell(fields, column(headers, 'exercise'))
    const reps = optionalNumber(cell(fields, column(headers, 'reps')))
    const weight = optionalNumber(cell(fields, column(headers, 'weightkg')))
    const duration = optionalNumber(cell(fields, column(headers, 'durations')))
    const distance = optionalNumber(cell(fields, column(headers, 'distancem')))
    const inclineRaw = cell(fields, column(headers, 'incline'))
    const incline = inclineRaw ? parseFinite(inclineRaw) : null
    const resistance = optionalNumber(cell(fields, column(headers, 'resistance')))
    const warmupRaw = cell(fields, column(headers, 'iswarmup')).toLowerCase()
    const warmup = warmupRaw === 'true' || warmupRaw === '1'
    const note = cell(fields, column(headers, 'note'))
    const multiplierRaw = cell(fields, column(headers, 'multiplier'))
    const multiplier = multiplierRaw ? parseNonNegative(multiplierRaw) : 1
    if (
      loggedAt == null || !name || name.length > 200 || note.length > 10_000 ||
      reps === undefined || weight === undefined || duration === undefined || distance === undefined ||
      (inclineRaw !== '' && incline == null) || resistance === undefined ||
      !['', 'true', 'false', '1', '0'].includes(warmupRaw) ||
      multiplier == null || multiplier <= 0 || multiplier > 10 ||
      (reps != null && (!Number.isInteger(reps) || reps > 1000)) ||
      (weight != null && weight > 10_000) || (duration != null && duration > 86_400) ||
      (distance != null && distance > 1_000_000) || (resistance != null && resistance > 10_000) ||
      !(reps != null && reps > 0 || weight != null && weight > 0 ||
        duration != null && duration > 0 || distance != null && distance > 0)
    ) { rowsSkipped++; continue }

    const key = dayKey(loggedAt)
    let session = sessions.get(key)
    if (!session) {
      session = { dayKey: key, loggedAt, completedAt: loggedAt, name: 'Fitbod Workout', exercises: [] }
      sessions.set(key, session)
    } else {
      session.loggedAt = Math.min(session.loggedAt, loggedAt)
      session.completedAt = Math.max(session.completedAt ?? loggedAt, loggedAt)
    }
    let exercise = session.exercises.find((item) => item.name === name)
    if (!exercise) {
      exercise = { name, rows: [] }
      session.exercises.push(exercise)
    }
    exercise.rows.push({
      date: dateRaw, loggedAt, exercise: name, reps: reps ?? null, weightKg: weight ?? null,
      durationS: duration ?? null, distanceM: distance ?? null, incline,
      resistance: resistance ?? null, isWarmup: warmup, note: note || null, multiplier,
      setType: warmup ? 'warmup' : (reps == null || reps === 0) && (weight == null || weight === 0) && duration != null && duration > 0
        ? 'timed' : 'normal',
    })
    setsFound++
    if (findExerciseByName(name)) matchedSets++
    else unmatched.add(name)
  }
  if (setsFound === 0) throw new Error('No valid workout sets were found in this CSV.')
  return {
    source: 'Fitbod', sessions: [...sessions.values()].sort((a, b) => b.loggedAt - a.loggedAt),
    setsFound, matchedSets, unmatchedExercises: [...unmatched].sort(), rowsSkipped,
    needsStrongWeightUnit: false,
  }
}

/** FitNotes writes set time as MM:SS or HH:MM:SS, unlike Strong's workout duration. */
function fitNotesSeconds(raw: string): number | null | undefined {
  if (!raw.trim()) return null
  const parts = raw.trim().split(':')
  if ((parts.length !== 2 && parts.length !== 3) ||
      !parts.every((part, index) => /^\d+$/.test(part) && (index === 0 || part.length === 2))) return undefined
  const numbers = parts.map(Number)
  if (numbers.slice(1).some((part) => part > 59)) return undefined
  const seconds = parts.length === 2
    ? numbers[0] * 60 + numbers[1]
    : numbers[0] * 3600 + numbers[1] * 60 + numbers[2]
  return Number.isSafeInteger(seconds) && seconds <= 86_400 ? seconds : undefined
}

function previewFitNotesIos(records: string[], headers: Map<string, number>, headerLength: number): ExternalWorkoutPreview {
  const sessions = new Map<string, GroupedSession>()
  const unmatched = new Set<string>()
  let rowsSkipped = 0
  let setsFound = 0
  let matchedSets = 0

  for (const record of records.slice(1)) {
    const fields = splitCsvLine(record)
    if (fields.length !== headerLength) { rowsSkipped++; continue }
    const dateRaw = cell(fields, column(headers, 'date'))
    const loggedAt = externalDate(dateRaw)
    const name = cell(fields, column(headers, 'exercise'))
    const note = cell(fields, column(headers, 'notes'))
    const kind = cell(fields, column(headers, 'kind')).toLowerCase()
    const kg = optionalNumber(cell(fields, column(headers, 'weightkg')))
    const lbs = optionalNumber(cell(fields, column(headers, 'weightlbs')))
    const reps = optionalNumber(cell(fields, column(headers, 'reps')))
    const distance = optionalNumber(cell(fields, column(headers, 'distance')))
    const distanceUnit = cell(fields, column(headers, 'distanceunit'))
    const durationS = fitNotesSeconds(cell(fields, column(headers, 'time')))
    const convertedWeight = lbs == null || lbs === undefined ? kg : kg == null ? lbToKg(lbs) : kg
    const convertedDistance = distance === undefined ? undefined
      : distance === 0 && !distanceUnit ? null : distanceMeters(distance, distanceUnit)
    if (
      loggedAt == null || !name || name.length > 200 || note.length > 10_000 ||
      !/^[wrdt]{1,4}$/.test(kind) || new Set(kind).size !== kind.length ||
      kg === undefined || lbs === undefined || reps === undefined ||
      distance === undefined || durationS === undefined || convertedDistance === undefined ||
      (kg != null && lbs != null && Math.abs(kg - lbToKg(lbs)) > 0.02) ||
      (reps != null && (!Number.isInteger(reps) || reps > 1000)) ||
      (convertedWeight != null && convertedWeight > 10_000) ||
      (convertedDistance != null && convertedDistance > 1_000_000) ||
      (kind.includes('r') && !(reps != null && reps > 0)) ||
      (kind.includes('d') && !(convertedDistance != null && convertedDistance > 0)) ||
      (kind.includes('t') && !(durationS != null && durationS > 0)) ||
      !(reps != null && reps > 0 || convertedWeight != null && convertedWeight > 0 ||
        durationS != null && durationS > 0 || convertedDistance != null && convertedDistance > 0)
    ) { rowsSkipped++; continue }

    const key = dayKey(loggedAt)
    let session = sessions.get(key)
    if (!session) {
      session = { dayKey: key, loggedAt, completedAt: loggedAt, name: 'FitNotes Workout', exercises: [] }
      sessions.set(key, session)
    }
    let exercise = session.exercises.find((item) => item.name === name)
    if (!exercise) {
      exercise = { name, rows: [] }
      session.exercises.push(exercise)
    }
    exercise.rows.push({
      date: dateRaw, loggedAt, exercise: name, reps: reps ?? null,
      weightKg: convertedWeight ?? null, durationS: durationS ?? null,
      distanceM: convertedDistance ?? null, incline: null, resistance: null,
      isWarmup: false, note: note || null, multiplier: 1,
      setType: reps == null && (convertedWeight == null || convertedWeight === 0) && durationS != null && durationS > 0
        ? 'timed' : 'normal',
    })
    setsFound++
    if (findExerciseByName(name)) matchedSets++
    else unmatched.add(name)
  }
  if (setsFound === 0) throw new Error('No valid workout sets were found in this CSV.')
  return {
    source: 'FitNotes iOS', sessions: [...sessions.values()].sort((a, b) => b.loggedAt - a.loggedAt),
    setsFound, matchedSets, unmatchedExercises: [...unmatched].sort(), rowsSkipped,
    needsStrongWeightUnit: false,
  }
}

function previewFitNotesAndroid(records: string[], headers: Map<string, number>, headerLength: number): ExternalWorkoutPreview {
  const sessions = new Map<string, GroupedSession>()
  const unmatched = new Set<string>()
  let rowsSkipped = 0
  let setsFound = 0
  let matchedSets = 0

  for (const record of records.slice(1)) {
    const fields = splitCsvLine(record)
    if (fields.length !== headerLength) { rowsSkipped++; continue }
    const dateRaw = cell(fields, column(headers, 'date'))
    const loggedAt = externalDate(dateRaw)
    const name = cell(fields, column(headers, 'exercise'))
    const note = cell(fields, column(headers, 'comment'))
    const rawWeight = optionalNumber(cell(fields, column(headers, 'weight')))
    const weightUnit = cell(fields, column(headers, 'weightunit'))
    const reps = optionalNumber(cell(fields, column(headers, 'reps')))
    const rawDistance = optionalNumber(cell(fields, column(headers, 'distance')))
    const distanceUnit = cell(fields, column(headers, 'distanceunit'))
    const durationS = fitNotesSeconds(cell(fields, column(headers, 'time')))
    // An unlabeled zero is an empty metric; never guess the unit of a positive value.
    const convertedWeight = rawWeight === 0 && !weightUnit ? null : weightKg(rawWeight ?? null, weightUnit)
    const convertedDistance = rawDistance === 0 && !distanceUnit ? null : distanceMeters(rawDistance ?? null, distanceUnit)
    if (
      loggedAt == null || !name || name.length > 200 || note.length > 10_000 ||
      rawWeight === undefined || reps === undefined || rawDistance === undefined || durationS === undefined ||
      convertedWeight === undefined || convertedDistance === undefined ||
      (reps != null && (!Number.isInteger(reps) || reps > 1000)) ||
      (convertedWeight != null && convertedWeight > 10_000) ||
      (convertedDistance != null && convertedDistance > 1_000_000) ||
      !(reps != null && reps > 0 || convertedWeight != null && convertedWeight > 0 ||
        durationS != null && durationS > 0 || convertedDistance != null && convertedDistance > 0)
    ) { rowsSkipped++; continue }

    const key = dayKey(loggedAt)
    let session = sessions.get(key)
    if (!session) {
      session = { dayKey: key, loggedAt, completedAt: loggedAt, name: 'FitNotes Workout', exercises: [] }
      sessions.set(key, session)
    }
    let exercise = session.exercises.find((item) => item.name === name)
    if (!exercise) {
      exercise = { name, rows: [] }
      session.exercises.push(exercise)
    }
    exercise.rows.push({
      date: dateRaw, loggedAt, exercise: name, reps: reps ?? null,
      weightKg: convertedWeight ?? null, durationS: durationS ?? null,
      distanceM: convertedDistance ?? null, incline: null, resistance: null,
      isWarmup: false, note: note || null, multiplier: 1,
      setType: reps == null && (convertedWeight == null || convertedWeight === 0) && durationS != null && durationS > 0
        ? 'timed' : 'normal',
    })
    setsFound++
    if (findExerciseByName(name)) matchedSets++
    else unmatched.add(name)
  }
  if (setsFound === 0) throw new Error('No valid workout sets were found in this CSV.')
  return {
    source: 'FitNotes Android', sessions: [...sessions.values()].sort((a, b) => b.loggedAt - a.loggedAt),
    setsFound, matchedSets, unmatchedExercises: [...unmatched].sort(), rowsSkipped,
    needsStrongWeightUnit: false,
  }
}

/** Parse third-party workout history without touching the local database. */
export function previewExternalWorkoutCsv(text: string, strongWeightUnit: StrongWeightUnit = 'kg'): ExternalWorkoutPreview {
  if (text.length > MAX_CSV_CHARACTERS) throw new Error('CSV exceeds the 20 MB import limit.')
  const records = splitCsvRecords(text)
  if (records.length < 2) throw new Error('CSV has no workout rows.')
  if (records.length - 1 > MAX_CSV_ROWS) throw new Error('CSV exceeds the 100,000-row import limit.')
  const headerFields = splitCsvLine(records[0])
  const headers = new Map<string, number>()
  headerFields.forEach((header, index) => {
    const normalized = key(header)
    if (normalized && !headers.has(normalized)) headers.set(normalized, index)
  })
  const source = sourceFromHeaders(headers)
  if (source === 'StrongLifts') return previewStrongLifts(records, headers, headerFields.length)
  if (source === 'FitNotes iOS') return previewFitNotesIos(records, headers, headerFields.length)
  if (source === 'FitNotes Android') return previewFitNotesAndroid(records, headers, headerFields.length)
  if (source === 'Fitbod') return previewFitbod(records, headers, headerFields.length)
  const strongWeight = column(headers, 'weightkg', 'weightlbs', 'weightlb', 'weight')
  const strongWeightHeader = key(headerFields[strongWeight] ?? '')
  const needsStrongWeightUnit = source === 'Strong' && headers.has('weight')
  const sessions = new Map<string, GroupedSession>()
  let rowsSkipped = 0
  let setsFound = 0
  let matchedSets = 0
  const unmatched = new Set<string>()

  for (const record of records.slice(1)) {
    const fields = splitCsvLine(record)
    if (fields.length !== headerFields.length) {
      rowsSkipped++
      continue
    }
    const startRaw = cell(fields, column(headers, source === 'Hevy' ? 'starttime' : 'date'))
    const startedAt = externalDate(startRaw)
    const name = cell(fields, column(headers, source === 'Hevy' ? 'exercisetitle' : 'exercisename'))
    const title = cell(fields, column(headers, source === 'Hevy' ? 'title' : 'workoutname')) || 'Imported Workout'
    const orderRaw = cell(fields, column(headers, source === 'Hevy' ? 'setindex' : 'setorder'))
    const order = Number(orderRaw.replace(/^w/i, ''))
    const warmup = /^w\d+$/i.test(orderRaw) || cell(fields, column(headers, 'settype')).toLowerCase() === 'warmup'
    const reps = optionalNumber(cell(fields, column(headers, 'reps')))
    const hevyWeightColumn = column(headers, 'weightkg', 'weightlbs')
    const hevyDistanceColumn = column(headers, 'distancekm', 'distancemiles', 'distancemeters')
    const rawWeight = optionalNumber(cell(fields, source === 'Hevy'
      ? hevyWeightColumn
      : strongWeight))
    const rawDuration = optionalNumber(cell(fields, column(headers, source === 'Hevy' ? 'durationseconds' : 'seconds')))
    const rawDistance = optionalNumber(cell(fields, source === 'Hevy'
      ? hevyDistanceColumn
      : column(headers, 'distance')))
    const rawUnit = source === 'Hevy'
      ? key(headerFields[hevyWeightColumn] ?? '') === 'weightlbs' ? 'lb' : 'kg'
      : strongWeightHeader === 'weightkg' ? 'kg'
        : strongWeightHeader === 'weightlbs' || strongWeightHeader === 'weightlb' ? 'lb'
          : cell(fields, column(headers, 'weightunit')) || strongWeightUnit
    const distanceUnit = source === 'Hevy'
      ? (key(headerFields[hevyDistanceColumn] ?? '') === 'distancemiles' ? 'mi'
        : key(headerFields[hevyDistanceColumn] ?? '') === 'distancemeters' ? 'm' : 'km')
      : cell(fields, column(headers, 'distanceunit')) || 'km'
    const convertedWeight = rawWeight === undefined ? undefined : weightKg(rawWeight, rawUnit)
    const convertedDistance = rawDistance === undefined ? undefined : distanceMeters(rawDistance, distanceUnit)
    const endRaw = cell(fields, column(headers, 'endtime'))
    const end = source === 'Hevy'
      ? (endRaw ? externalDate(endRaw) : startedAt)
      : startedAt == null ? null : startedAt + (durationMs(cell(fields, column(headers, 'duration', 'workoutduration'))) ?? 0)
    const note = cell(fields, column(headers, source === 'Hevy' ? 'exercisenotes' : 'notes'))
    if (
      startedAt == null || end == null || end < startedAt || !name ||
      name.length > 200 || title.length > 200 || note.length > 10_000 || end - startedAt > 7 * 86_400_000 ||
      !Number.isInteger(order) || order < 0 || reps === undefined ||
      (reps != null && !Number.isInteger(reps)) ||
      (reps != null && reps > 1000) ||
      rawWeight === undefined || rawDuration === undefined || rawDistance === undefined ||
      convertedWeight === undefined || convertedDistance === undefined ||
      (convertedWeight != null && convertedWeight > 10_000) ||
      (rawDuration != null && rawDuration > 86_400) ||
      (convertedDistance != null && convertedDistance > 1_000_000) ||
      !(reps != null && reps > 0 || rawDuration != null && rawDuration > 0 || convertedDistance != null && convertedDistance > 0)
    ) {
      rowsSkipped++
      continue
    }
    const setTypeRaw = cell(fields, column(headers, 'settype')).toLowerCase()
    const setType = warmup ? 'warmup'
      : setTypeRaw === 'dropset' ? 'drop'
      : setTypeRaw === 'failure' ? 'amrap'
      : reps == null && rawDuration != null && rawDuration > 0 ? 'timed'
      : 'normal'
    const rpe = optionalNumber(cell(fields, column(headers, 'rpe')))
    const row: ParsedSetRow = {
      date: startRaw,
      loggedAt: end,
      exercise: name,
      reps: reps ?? null,
      weightKg: convertedWeight ?? null,
      durationS: rawDuration ?? null,
      distanceM: convertedDistance ?? null,
      incline: null,
      resistance: null,
      isWarmup: warmup,
      note: note || null,
      multiplier: 1,
      setType,
      rir: rpe != null && rpe >= 1 && rpe <= 10 ? 10 - rpe : null,
      hitFailure: setTypeRaw === 'failure',
    }
    const sessionKey = `${startedAt}|${end}|${title}`
    let session = sessions.get(sessionKey)
    if (!session) {
      session = { dayKey: dayKey(startedAt), loggedAt: startedAt, completedAt: end, name: title, exercises: [] }
      sessions.set(sessionKey, session)
    }
    let exercise = session.exercises.find((item) => item.name === name)
    if (!exercise) {
      exercise = { name, rows: [] }
      session.exercises.push(exercise)
    }
    exercise.rows.push(row)
    setsFound++
    if (findExerciseByName(name)) matchedSets++
    else unmatched.add(name)
  }
  if (setsFound === 0) throw new Error('No valid workout sets were found in this CSV.')
  return {
    source,
    sessions: [...sessions.values()].sort((a, b) => b.loggedAt - a.loggedAt),
    setsFound,
    matchedSets,
    unmatchedExercises: [...unmatched].sort(),
    rowsSkipped,
    needsStrongWeightUnit,
  }
}
