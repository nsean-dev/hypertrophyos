// Mutations and queries over the user-data tables.
import {
  db,
  newId,
  getSettings,
  getPlanConfig,
  updateSettings,
  DEFAULT_SETTINGS,
  DEFAULT_PLAN,
} from './db'
import { findExerciseByName, getExercise as getExerciseContent } from './content'
import {
  parseWorkoutCsvWithStats,
  groupRowsIntoSessions,
  toWorkoutCsv,
  formatExportDate,
  type ParsedSetRow,
  type GroupedSession,
} from '../lib/csv'
import { clamp, sanitizeFinite, sanitizeNonNegative, sanitizeMultiplier } from '../lib/num'
import { computeRecovery, RECOVERY_CONFIG } from '../engines/recovery'
import { computeWeeklyTargets, weekBounds, targetDeficitMultipliers } from '../engines/targets'
import {
  GENERATOR_CONFIG,
  generateWorkout,
  type GeneratedWorkout,
  type GeneratorProgressionHistory,
  type SplitDay,
} from '../engines/generator'
import type {
  Workout,
  WorkoutExercise,
  ExerciseSet,
  BodyMetric,
  Settings,
  PlanConfig,
  Units,
  Experience,
  TrainingSplit,
  Goal,
  Variability,
  WorkoutTemplate,
  TemplateExercise,
  TemplateSource,
} from '../types'

const BACKUP_APP = 'HypertrophyOS'
const BACKUP_VERSION = 2
// Restore accepts every shipped backup version; export always writes the current one. v1 files
// predate workout templates, so their template arrays normalize to [] (see normalizeHypertrophyOSBackup).
const ACCEPTED_BACKUP_VERSIONS = [1, 2] as const

export interface HypertrophyOSBackup {
  app: typeof BACKUP_APP
  version: typeof BACKUP_VERSION
  exportedAt: number
  data: {
    settings: Settings
    planConfig: PlanConfig
    workouts: Workout[]
    workoutExercises: WorkoutExercise[]
    exerciseSets: ExerciseSet[]
    bodyMetrics: BodyMetric[]
    workoutTemplates: WorkoutTemplate[]
    templateExercises: TemplateExercise[]
  }
}

export interface BackupRestoreResult {
  workoutsRestored: number
  workoutExercisesRestored: number
  setsRestored: number
  bodyMetricsRestored: number
  templatesRestored: number
  templateExercisesRestored: number
}

const TEMPLATE_SOURCE_VALUES: TemplateSource[] = ['manual', 'from_workout', 'generated']

/** Normalize the numeric fields of a set patch so NaN/Infinity/negatives never persist. */
function sanitizeSetFields(p: Partial<ExerciseSet>): Partial<ExerciseSet> {
  const out: Partial<ExerciseSet> = { ...p }
  if ('reps' in out) out.reps = sanitizeNonNegative(out.reps)
  if ('weightKg' in out) out.weightKg = sanitizeNonNegative(out.weightKg)
  if ('durationS' in out) out.durationS = sanitizeNonNegative(out.durationS)
  if ('distanceM' in out) out.distanceM = sanitizeNonNegative(out.distanceM)
  if ('resistance' in out) out.resistance = sanitizeNonNegative(out.resistance)
  if ('incline' in out) out.incline = sanitizeFinite(out.incline)
  if ('multiplier' in out) out.multiplier = sanitizeMultiplier(out.multiplier)
  return out
}

/** A logged-at timestamp must be a positive epoch-ms; 0/negative/NaN fall back to now. */
function validLoggedAt(v: number | null | undefined): number {
  const t = sanitizeNonNegative(v)
  return t != null && t > 0 ? t : Date.now()
}

function sanitizeRange(v: number | null | undefined, max: number): number | null {
  const n = sanitizeNonNegative(v)
  return n == null ? null : clamp(n, 0, max)
}

function sanitizeNote(v: string | null | undefined): string | null {
  return typeof v === 'string' ? v.trim() || null : null
}

// ---- Workout lifecycle -----------------------------------------------------

export async function createWorkout(name: string): Promise<string> {
  const id = newId('w')
  const workout: Workout = {
    id,
    name: name.trim() || 'New Workout',
    status: 'in_progress',
    source: 'manual',
    startedAt: Date.now(),
    completedAt: null,
  }
  await db.workouts.put(workout)
  return id
}

export async function renameWorkout(workoutId: string, name: string): Promise<void> {
  await db.workouts.update(workoutId, { name: name.trim() || 'Workout' })
}

export async function completeWorkout(workoutId: string): Promise<void> {
  await db.workouts.update(workoutId, {
    status: 'completed',
    completedAt: Date.now(),
  })
}

export async function deleteWorkout(workoutId: string): Promise<void> {
  const wes = await db.workoutExercises.where({ workoutId }).toArray()
  const weIds = wes.map((w) => w.id)
  await db.transaction('rw', db.workouts, db.workoutExercises, db.exerciseSets, async () => {
    for (const weId of weIds) {
      await db.exerciseSets.where({ workoutExerciseId: weId }).delete()
    }
    await db.workoutExercises.where({ workoutId }).delete()
    await db.workouts.delete(workoutId)
  })
}

// ---- Generated workouts (Phase 2) ------------------------------------------

/** Persist a generator output as an in-progress workout the logging flow understands. */
export async function createGeneratedWorkout(gen: GeneratedWorkout): Promise<string> {
  const workoutId = newId('w')
  const workout: Workout = {
    id: workoutId,
    name: gen.name,
    status: 'in_progress',
    source: 'generated',
    startedAt: Date.now(),
    completedAt: null,
  }
  const wes: WorkoutExercise[] = gen.exercises.map((e, i) => ({
    id: newId('we'),
    workoutId,
    exerciseId: e.exerciseId,
    orderIndex: i,
    isFocus: e.isFocus,
    supersetGroup: e.supersetGroup,
    targetSets: e.targetSets,
    targetReps: e.targetReps,
    targetWeightKg: e.targetWeightKg,
    restSeconds: e.restSeconds,
  }))
  await db.transaction('rw', db.workouts, db.workoutExercises, async () => {
    await db.workouts.put(workout)
    await db.workoutExercises.bulkPut(wes)
  })
  return workoutId
}

/**
 * Gather inputs (plan, recovery, recent history) and run the generator, persisting
 * the result. `day` optionally forces a split day (Swap); otherwise the freshest is
 * auto-picked. Returns the new workout id.
 */
export async function generateAndCreateWorkout(day?: SplitDay): Promise<string> {
  const [plan, settings] = await Promise.all([getPlanConfig(), getSettings()])
  const now = Date.now()
  const cut = now - RECOVERY_CONFIG.capacityWindowDays * 86_400_000
  const sets = await db.exerciseSets.where('loggedAt').above(cut).toArray()
  const weIds = [...new Set(sets.map((s) => s.workoutExerciseId))]
  const wes = await db.workoutExercises.bulkGet(weIds)
  const exerciseIdByWe = new Map<string, string>()
  for (const we of wes) if (we) exerciseIdByWe.set(we.id, we.exerciseId)

  const recovery = computeRecovery(sets, exerciseIdByWe, {
    now,
    bodyweightKg: settings.bodyweightKg,
    experience: plan.experience,
  })

  // Weekly-target deficit so the generator boosts muscles behind for the week.
  const { start, end } = weekBounds(now)
  const { muscles } = computeWeeklyTargets(sets, exerciseIdByWe, {
    weekStart: start,
    weekEnd: end,
    goal: plan.goal,
  })
  const targetDeficit = targetDeficitMultipliers(muscles)

  // Last working weight per exercise (legacy fallback), detailed progression source,
  // and recently-used exercise ids (variability).
  const lastWeightByExercise = new Map<string, number>()
  const lastAtByExercise = new Map<string, number>()
  const progressionByExercise = new Map<string, GeneratorProgressionHistory>()
  const progressionAtByExercise = new Map<string, number>()
  const setsByWorkoutExercise = new Map<string, ExerciseSet[]>()
  const recentExerciseIds = new Set<string>()
  const recentCut = now - 14 * 86_400_000
  for (const s of sets) {
    const existingSets = setsByWorkoutExercise.get(s.workoutExerciseId)
    if (existingSets) existingSets.push(s)
    else setsByWorkoutExercise.set(s.workoutExerciseId, [s])

    if (s.isWarmup || s.weightKg == null || s.weightKg <= 0) continue
    const exId = exerciseIdByWe.get(s.workoutExerciseId)
    if (!exId) continue
    if (s.loggedAt >= recentCut) recentExerciseIds.add(exId)
    if (s.loggedAt > (lastAtByExercise.get(exId) ?? -1)) {
      lastAtByExercise.set(exId, s.loggedAt)
      lastWeightByExercise.set(exId, s.weightKg)
    }
  }
  const repRange = GENERATOR_CONFIG.repRanges[plan.goal]
  for (const we of wes) {
    if (!we) continue
    const sessionSets = setsByWorkoutExercise.get(we.id) ?? []
    const workingSets = sessionSets.filter((s) => !s.isWarmup && s.reps != null)
    if (workingSets.length === 0) continue
    const latestAt = workingSets.reduce((max, s) => Math.max(max, s.loggedAt), 0)
    if (latestAt <= (progressionAtByExercise.get(we.exerciseId) ?? -1)) continue
    const topWeightKg = workingSets.reduce((max, s) => Math.max(max, s.weightKg ?? 0), 0)
    progressionAtByExercise.set(we.exerciseId, latestAt)
    progressionByExercise.set(we.exerciseId, {
      prescription: {
        sets: we.targetSets ?? Math.max(1, workingSets.length),
        reps: we.targetReps ?? repRange[0],
        weightKg: we.targetWeightKg ?? (topWeightKg > 0 ? topWeightKg : null),
        repRange,
      },
      performance: sessionSets,
      mode: plan.goal === 'strength' ? 'weight_first' : 'reps_first',
    })
  }

  const gen = generateWorkout({
    plan,
    recovery,
    bodyweightKg: settings.bodyweightKg,
    lastWeightByExercise,
    progressionByExercise,
    recentExerciseIds,
    targetDeficit,
    day,
  })
  return createGeneratedWorkout(gen)
}

// ---- Workout templates (saved workouts, Phase 4) ---------------------------

interface BuilderOptions {
  now?: number
  makeId?: (prefix: string) => string
}

/** Copy a workout-exercise prescription into a fresh template slot (pure). */
function templateExerciseFromWorkoutExercise(
  templateId: string,
  we: WorkoutExercise,
  orderIndex: number,
  id: string,
): TemplateExercise {
  return {
    id,
    templateId,
    exerciseId: we.exerciseId,
    orderIndex,
    isFocus: we.isFocus,
    supersetGroup: we.supersetGroup,
    targetSets: we.targetSets,
    targetReps: we.targetReps,
    targetWeightKg: we.targetWeightKg,
    restSeconds: we.restSeconds,
  }
}

/**
 * Build a template + its slots from a workout's exercises (pure — no DB). Re-indexes orderIndex
 * contiguously and mints fresh ids. Total on empty input (returns no slots); the DB op rejects an
 * empty save. now/makeId are injectable for deterministic tests (mirrors buildBodyMetricRecord).
 */
export function buildTemplateFromWorkout(
  input: {
    name: string
    source: TemplateSource
    sourceWorkoutId: string | null
    wes: WorkoutExercise[]
  },
  { now = Date.now(), makeId = newId }: BuilderOptions = {},
): { template: WorkoutTemplate; templateExercises: TemplateExercise[] } {
  const templateId = makeId('wt')
  const template: WorkoutTemplate = {
    id: templateId,
    name: input.name.trim() || 'Template',
    notes: null,
    source: input.source,
    sourceWorkoutId: input.sourceWorkoutId,
    programId: null,
    programOrderIndex: null,
    createdAt: now,
    updatedAt: now,
  }
  const ordered = [...input.wes].sort((a, b) => a.orderIndex - b.orderIndex)
  const templateExercises = ordered.map((we, i) =>
    templateExerciseFromWorkoutExercise(templateId, we, i, makeId('te')),
  )
  return { template, templateExercises }
}

/**
 * Build an in-progress workout + its slots from a template (pure — no DB). Creates ZERO ExerciseSet
 * rows: a template is a plan, not a log, so the logged set stays the single source of truth. An
 * unknown/deleted exerciseId is preserved verbatim (the id is the source of truth; the UI falls back
 * to the raw id).
 */
export function buildWorkoutRecordsFromTemplate(
  template: WorkoutTemplate,
  templateExercises: TemplateExercise[],
  { now = Date.now(), makeId = newId }: BuilderOptions = {},
): { workout: Workout; workoutExercises: WorkoutExercise[] } {
  const workoutId = makeId('w')
  const workout: Workout = {
    id: workoutId,
    name: template.name.trim() || 'Workout',
    status: 'in_progress',
    source: 'template',
    startedAt: now,
    completedAt: null,
  }
  const ordered = [...templateExercises].sort((a, b) => a.orderIndex - b.orderIndex)
  const workoutExercises: WorkoutExercise[] = ordered.map((te, i) => ({
    id: makeId('we'),
    workoutId,
    exerciseId: te.exerciseId,
    orderIndex: i,
    isFocus: te.isFocus,
    supersetGroup: te.supersetGroup,
    targetSets: te.targetSets,
    targetReps: te.targetReps,
    targetWeightKg: te.targetWeightKg,
    restSeconds: te.restSeconds,
  }))
  return { workout, workoutExercises }
}

export interface TemplateSummary {
  template: WorkoutTemplate
  exerciseCount: number
}

/** Templates with their exercise counts, newest first (one templates read + one grouped count). */
export async function listTemplateSummaries(): Promise<TemplateSummary[]> {
  const templates = await db.workoutTemplates.orderBy('updatedAt').reverse().toArray()
  if (templates.length === 0) return []
  const tes = await db.templateExercises.toArray()
  const counts = new Map<string, number>()
  for (const te of tes) counts.set(te.templateId, (counts.get(te.templateId) ?? 0) + 1)
  return templates.map((template) => ({ template, exerciseCount: counts.get(template.id) ?? 0 }))
}

export async function getTemplateExercises(templateId: string): Promise<TemplateExercise[]> {
  return db.templateExercises.where('templateId').equals(templateId).sortBy('orderIndex')
}

/** Save a workout (active or past) as a reusable template. Throws on a missing or empty workout. */
export async function saveWorkoutAsTemplate(workoutId: string, name?: string): Promise<string> {
  const workout = await db.workouts.get(workoutId)
  if (!workout) throw new Error('Workout not found.')
  const wes = await db.workoutExercises.where('workoutId').equals(workoutId).sortBy('orderIndex')
  if (wes.length === 0) throw new Error('Add at least one exercise before saving a template.')
  const { template, templateExercises } = buildTemplateFromWorkout({
    name: name ?? workout.name,
    source: 'from_workout',
    sourceWorkoutId: workout.id,
    wes,
  })
  await db.transaction('rw', db.workoutTemplates, db.templateExercises, async () => {
    await db.workoutTemplates.put(template)
    await db.templateExercises.bulkPut(templateExercises)
  })
  return template.id
}

/** Instantiate a fresh in-progress workout from a saved template. Returns the new workout id. */
export async function createWorkoutFromTemplate(templateId: string): Promise<string> {
  const template = await db.workoutTemplates.get(templateId)
  if (!template) throw new Error('Template not found.')
  const tes = await getTemplateExercises(templateId)
  const { workout, workoutExercises } = buildWorkoutRecordsFromTemplate(template, tes)
  await db.transaction('rw', db.workouts, db.workoutExercises, async () => {
    await db.workouts.put(workout)
    if (workoutExercises.length > 0) await db.workoutExercises.bulkPut(workoutExercises)
  })
  return workout.id
}

export async function renameTemplate(templateId: string, name: string): Promise<void> {
  await db.workoutTemplates.update(templateId, {
    name: name.trim() || 'Template',
    updatedAt: Date.now(),
  })
}

export async function deleteTemplate(templateId: string): Promise<void> {
  await db.transaction('rw', db.workoutTemplates, db.templateExercises, async () => {
    await db.templateExercises.where({ templateId }).delete()
    await db.workoutTemplates.delete(templateId)
  })
}

// ---- Exercise slots --------------------------------------------------------

export async function addExerciseToWorkout(
  workoutId: string,
  exerciseId: string,
): Promise<string> {
  const count = await db.workoutExercises.where({ workoutId }).count()
  const settings = await getSettings()
  const id = newId('we')
  const we: WorkoutExercise = {
    id,
    workoutId,
    exerciseId,
    orderIndex: count,
    isFocus: false,
    supersetGroup: null,
    targetSets: 3,
    targetReps: 10,
    targetWeightKg: null,
    restSeconds: settings.defaultRestSeconds,
  }
  await db.workoutExercises.put(we)
  return id
}

export async function removeWorkoutExercise(workoutExerciseId: string): Promise<void> {
  await db.transaction('rw', db.workoutExercises, db.exerciseSets, async () => {
    await db.exerciseSets.where({ workoutExerciseId }).delete()
    await db.workoutExercises.delete(workoutExerciseId)
  })
}

// ---- Set logging -----------------------------------------------------------

export async function logSet(
  workoutExerciseId: string,
  data: Partial<ExerciseSet>,
): Promise<string> {
  const count = await db.exerciseSets.where({ workoutExerciseId }).count()
  const id = newId('s')
  const clean = sanitizeSetFields(data)
  const set: ExerciseSet = {
    id,
    workoutExerciseId,
    setIndex: count,
    reps: clean.reps ?? null,
    weightKg: clean.weightKg ?? null,
    durationS: clean.durationS ?? null,
    distanceM: clean.distanceM ?? null,
    incline: clean.incline ?? null,
    resistance: clean.resistance ?? null,
    isWarmup: clean.isWarmup ?? false,
    note: clean.note ?? null,
    multiplier: sanitizeMultiplier(data.multiplier),
    loggedAt: validLoggedAt(data.loggedAt),
  }
  await db.exerciseSets.put(set)
  return id
}

export async function updateSet(
  setId: string,
  patch: Partial<ExerciseSet>,
): Promise<void> {
  await db.exerciseSets.update(setId, sanitizeSetFields(patch))
}

export async function deleteSet(setId: string): Promise<void> {
  await db.exerciseSets.delete(setId)
}

// ---- Body composition ------------------------------------------------------

export type BodyMetricInput = Partial<Omit<BodyMetric, 'id'>>

export function normalizeBodyMetricPatch(patch: BodyMetricInput): BodyMetricInput {
  const out: BodyMetricInput = {}
  if ('loggedAt' in patch) out.loggedAt = validLoggedAt(patch.loggedAt)
  if ('bodyweightKg' in patch) out.bodyweightKg = sanitizeRange(patch.bodyweightKg, 1000)
  if ('bodyFatPct' in patch) out.bodyFatPct = sanitizeRange(patch.bodyFatPct, 100)
  if ('chestCm' in patch) out.chestCm = sanitizeRange(patch.chestCm, 1000)
  if ('waistCm' in patch) out.waistCm = sanitizeRange(patch.waistCm, 1000)
  if ('hipsCm' in patch) out.hipsCm = sanitizeRange(patch.hipsCm, 1000)
  if ('armCm' in patch) out.armCm = sanitizeRange(patch.armCm, 1000)
  if ('thighCm' in patch) out.thighCm = sanitizeRange(patch.thighCm, 1000)
  if ('note' in patch) out.note = sanitizeNote(patch.note)
  return out
}

export function buildBodyMetricRecord(
  data: BodyMetricInput,
  id = newId('bm'),
  now = Date.now(),
): BodyMetric {
  const clean = normalizeBodyMetricPatch({ ...data, loggedAt: data.loggedAt ?? now })
  return {
    id,
    loggedAt: clean.loggedAt ?? now,
    bodyweightKg: clean.bodyweightKg ?? null,
    bodyFatPct: clean.bodyFatPct ?? null,
    chestCm: clean.chestCm ?? null,
    waistCm: clean.waistCm ?? null,
    hipsCm: clean.hipsCm ?? null,
    armCm: clean.armCm ?? null,
    thighCm: clean.thighCm ?? null,
    note: clean.note ?? null,
  }
}

async function syncBodyweightSettingFromLatestMetric(): Promise<void> {
  const latest = await db.bodyMetrics
    .orderBy('loggedAt')
    .reverse()
    .filter((m) => m.bodyweightKg != null && m.bodyweightKg > 0)
    .first()
  if (latest?.bodyweightKg != null) await updateSettings({ bodyweightKg: latest.bodyweightKg })
}

export async function createBodyMetric(data: BodyMetricInput): Promise<string> {
  const metric = buildBodyMetricRecord(data)
  await db.bodyMetrics.put(metric)
  await syncBodyweightSettingFromLatestMetric()
  return metric.id
}

export async function updateBodyMetric(id: string, patch: BodyMetricInput): Promise<void> {
  await db.bodyMetrics.update(id, normalizeBodyMetricPatch(patch))
  await syncBodyweightSettingFromLatestMetric()
}

export async function deleteBodyMetric(id: string): Promise<void> {
  await db.bodyMetrics.delete(id)
  await syncBodyweightSettingFromLatestMetric()
}

export async function listBodyMetrics(): Promise<BodyMetric[]> {
  return db.bodyMetrics.orderBy('loggedAt').reverse().toArray()
}

export async function latestBodyMetric(): Promise<BodyMetric | undefined> {
  return db.bodyMetrics.orderBy('loggedAt').reverse().first()
}

// ---- Full JSON backup / restore -------------------------------------------

const UNIT_VALUES: Units[] = ['kg', 'lb']
const EXPERIENCE_VALUES: Experience[] = ['beginner', 'intermediate', 'advanced']
const SPLIT_VALUES: TrainingSplit[] = ['full_body', 'upper_lower', 'push_pull_legs']
const GOAL_VALUES: Goal[] = ['build_muscle', 'strength', 'endurance', 'general']
const VARIABILITY_VALUES: Variability[] = ['consistent', 'balanced', 'varied']

function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== 'object' || value == null || Array.isArray(value)) {
    throw new Error(`${label} must be an object.`)
  }
  return value as Record<string, unknown>
}

function stringField(obj: Record<string, unknown>, key: string, label: string): string {
  const value = obj[key]
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`${label}.${key} must be a non-empty string.`)
  }
  return value
}

function boolField(obj: Record<string, unknown>, key: string, label: string): boolean {
  const value = obj[key]
  if (typeof value !== 'boolean') throw new Error(`${label}.${key} must be a boolean.`)
  return value
}

function optionalBoolField(
  obj: Record<string, unknown>,
  key: string,
  label: string,
  fallback: boolean,
): boolean {
  const value = obj[key]
  if (value == null) return fallback
  if (typeof value !== 'boolean') throw new Error(`${label}.${key} must be a boolean.`)
  return value
}

function finiteNumberField(obj: Record<string, unknown>, key: string, label: string): number {
  const value = obj[key]
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${label}.${key} must be a finite number.`)
  }
  return value
}

function nullableFiniteField(
  obj: Record<string, unknown>,
  key: string,
  label: string,
): number | null {
  const value = obj[key]
  if (value == null) return null
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${label}.${key} must be a finite number or null.`)
  }
  return value
}

function nullableStringField(
  obj: Record<string, unknown>,
  key: string,
  label: string,
): string | null {
  const value = obj[key]
  if (value == null) return null
  if (typeof value !== 'string') throw new Error(`${label}.${key} must be a string or null.`)
  return value
}

function oneOf<T extends string>(
  value: unknown,
  values: readonly T[],
  label: string,
): T {
  if (typeof value === 'string' && (values as readonly string[]).includes(value)) {
    return value as T
  }
  throw new Error(`${label} has an unsupported value.`)
}

function tableArray<T>(
  obj: Record<string, unknown>,
  key: string,
  mapper: (value: unknown, label: string) => T,
): T[] {
  const value = obj[key]
  if (!Array.isArray(value)) throw new Error(`backup.data.${key} must be an array.`)
  return value.map((item, index) => mapper(item, `backup.data.${key}[${index}]`))
}

function normalizeBackupSettings(value: unknown): Settings {
  const obj = asRecord(value, 'backup.data.settings')
  const rawOnboardingCompletedAt = obj.onboardingCompletedAt
  const onboardingCompletedAt =
    rawOnboardingCompletedAt == null
      ? null
      : sanitizeNonNegative(
          finiteNumberField(obj, 'onboardingCompletedAt', 'backup.data.settings'),
        )
  return {
    id: 'singleton',
    units: oneOf(obj.units, UNIT_VALUES, 'backup.data.settings.units'),
    defaultRestSeconds: clamp(
      Math.round(finiteNumberField(obj, 'defaultRestSeconds', 'backup.data.settings')),
      0,
      3600,
    ),
    bodyweightKg: clamp(finiteNumberField(obj, 'bodyweightKg', 'backup.data.settings'), 0, 1000),
    onboardingCompletedAt,
  }
}

function normalizeBackupPlan(value: unknown): PlanConfig {
  const obj = asRecord(value, 'backup.data.planConfig')
  const equipment = obj.equipment
  if (!Array.isArray(equipment)) {
    throw new Error('backup.data.planConfig.equipment must be an array.')
  }
  return {
    id: 'singleton',
    workoutsPerWeek: clamp(
      Math.round(finiteNumberField(obj, 'workoutsPerWeek', 'backup.data.planConfig')),
      1,
      14,
    ),
    sessionDurationMin: clamp(
      Math.round(finiteNumberField(obj, 'sessionDurationMin', 'backup.data.planConfig')),
      10,
      180,
    ),
    experience: oneOf(obj.experience, EXPERIENCE_VALUES, 'backup.data.planConfig.experience'),
    trainingSplit: oneOf(obj.trainingSplit, SPLIT_VALUES, 'backup.data.planConfig.trainingSplit'),
    goal: oneOf(obj.goal, GOAL_VALUES, 'backup.data.planConfig.goal'),
    exerciseVariability: oneOf(
      obj.exerciseVariability,
      VARIABILITY_VALUES,
      'backup.data.planConfig.exerciseVariability',
    ),
    focusExercisesEnabled: boolField(obj, 'focusExercisesEnabled', 'backup.data.planConfig'),
    warmupSetsEnabled: boolField(obj, 'warmupSetsEnabled', 'backup.data.planConfig'),
    circuitsSupersetsEnabled: boolField(
      obj,
      'circuitsSupersetsEnabled',
      'backup.data.planConfig',
    ),
    timedIntervalsEnabled: optionalBoolField(
      obj,
      'timedIntervalsEnabled',
      'backup.data.planConfig',
      DEFAULT_PLAN.timedIntervalsEnabled,
    ),
    cardioEnabled: optionalBoolField(
      obj,
      'cardioEnabled',
      'backup.data.planConfig',
      DEFAULT_PLAN.cardioEnabled,
    ),
    stretchingEnabled: optionalBoolField(
      obj,
      'stretchingEnabled',
      'backup.data.planConfig',
      DEFAULT_PLAN.stretchingEnabled,
    ),
    equipment: [...new Set(equipment.map((item) => String(item).trim()).filter(Boolean))],
    bodyweightOnly: boolField(obj, 'bodyweightOnly', 'backup.data.planConfig'),
  }
}

function nullableTimestamp(obj: Record<string, unknown>, key: string, label: string): number | null {
  const value = nullableFiniteField(obj, key, label)
  return value == null ? null : sanitizeNonNegative(value)
}

function normalizeBackupWorkout(value: unknown, label: string): Workout {
  const obj = asRecord(value, label)
  return {
    id: stringField(obj, 'id', label),
    name: stringField(obj, 'name', label).trim() || 'Workout',
    status: oneOf(obj.status, ['planned', 'in_progress', 'completed'] as const, `${label}.status`),
    source: oneOf(
      obj.source,
      ['manual', 'generated', 'template', 'import'] as const,
      `${label}.source`,
    ),
    startedAt: nullableTimestamp(obj, 'startedAt', label),
    completedAt: nullableTimestamp(obj, 'completedAt', label),
  }
}

function nullableWholeNumber(
  obj: Record<string, unknown>,
  key: string,
  label: string,
): number | null {
  const value = nullableFiniteField(obj, key, label)
  return value == null ? null : Math.max(0, Math.round(value))
}

function normalizeBackupWorkoutExercise(value: unknown, label: string): WorkoutExercise {
  const obj = asRecord(value, label)
  return {
    id: stringField(obj, 'id', label),
    workoutId: stringField(obj, 'workoutId', label),
    exerciseId: stringField(obj, 'exerciseId', label),
    orderIndex: Math.max(0, Math.round(finiteNumberField(obj, 'orderIndex', label))),
    isFocus: boolField(obj, 'isFocus', label),
    supersetGroup: nullableWholeNumber(obj, 'supersetGroup', label),
    targetSets: nullableWholeNumber(obj, 'targetSets', label),
    targetReps: nullableWholeNumber(obj, 'targetReps', label),
    targetWeightKg: sanitizeNonNegative(nullableFiniteField(obj, 'targetWeightKg', label)),
    restSeconds: nullableWholeNumber(obj, 'restSeconds', label),
  }
}

function normalizeBackupSet(value: unknown, label: string): ExerciseSet {
  const obj = asRecord(value, label)
  const clean = sanitizeSetFields({
    reps: nullableFiniteField(obj, 'reps', label),
    weightKg: nullableFiniteField(obj, 'weightKg', label),
    durationS: nullableFiniteField(obj, 'durationS', label),
    distanceM: nullableFiniteField(obj, 'distanceM', label),
    incline: nullableFiniteField(obj, 'incline', label),
    resistance: nullableFiniteField(obj, 'resistance', label),
    multiplier: finiteNumberField(obj, 'multiplier', label),
  })
  return {
    id: stringField(obj, 'id', label),
    workoutExerciseId: stringField(obj, 'workoutExerciseId', label),
    setIndex: Math.max(0, Math.round(finiteNumberField(obj, 'setIndex', label))),
    reps: clean.reps ?? null,
    weightKg: clean.weightKg ?? null,
    durationS: clean.durationS ?? null,
    distanceM: clean.distanceM ?? null,
    incline: clean.incline ?? null,
    resistance: clean.resistance ?? null,
    isWarmup: boolField(obj, 'isWarmup', label),
    note: nullableStringField(obj, 'note', label),
    multiplier: clean.multiplier ?? 1,
    loggedAt: validLoggedAt(finiteNumberField(obj, 'loggedAt', label)),
  }
}

function normalizeBackupBodyMetric(value: unknown, label: string): BodyMetric {
  const obj = asRecord(value, label)
  return buildBodyMetricRecord(
    {
      loggedAt: finiteNumberField(obj, 'loggedAt', label),
      bodyweightKg: nullableFiniteField(obj, 'bodyweightKg', label),
      bodyFatPct: nullableFiniteField(obj, 'bodyFatPct', label),
      chestCm: nullableFiniteField(obj, 'chestCm', label),
      waistCm: nullableFiniteField(obj, 'waistCm', label),
      hipsCm: nullableFiniteField(obj, 'hipsCm', label),
      armCm: nullableFiniteField(obj, 'armCm', label),
      thighCm: nullableFiniteField(obj, 'thighCm', label),
      note: nullableStringField(obj, 'note', label),
    },
    stringField(obj, 'id', label),
  )
}

function normalizeBackupTemplate(value: unknown, label: string): WorkoutTemplate {
  const obj = asRecord(value, label)
  return {
    id: stringField(obj, 'id', label),
    name: stringField(obj, 'name', label).trim() || 'Template',
    notes: nullableStringField(obj, 'notes', label),
    source: oneOf(obj.source, TEMPLATE_SOURCE_VALUES, `${label}.source`),
    sourceWorkoutId: nullableStringField(obj, 'sourceWorkoutId', label),
    programId: nullableStringField(obj, 'programId', label),
    programOrderIndex: nullableWholeNumber(obj, 'programOrderIndex', label),
    createdAt: validLoggedAt(finiteNumberField(obj, 'createdAt', label)),
    updatedAt: validLoggedAt(finiteNumberField(obj, 'updatedAt', label)),
  }
}

// Prescription fields are normalized byte-for-byte like normalizeBackupWorkoutExercise so a
// from_workout template restores consistently with its origin workout.
function normalizeBackupTemplateExercise(value: unknown, label: string): TemplateExercise {
  const obj = asRecord(value, label)
  return {
    id: stringField(obj, 'id', label),
    templateId: stringField(obj, 'templateId', label),
    exerciseId: stringField(obj, 'exerciseId', label),
    orderIndex: Math.max(0, Math.round(finiteNumberField(obj, 'orderIndex', label))),
    isFocus: boolField(obj, 'isFocus', label),
    supersetGroup: nullableWholeNumber(obj, 'supersetGroup', label),
    targetSets: nullableWholeNumber(obj, 'targetSets', label),
    targetReps: nullableWholeNumber(obj, 'targetReps', label),
    targetWeightKg: sanitizeNonNegative(nullableFiniteField(obj, 'targetWeightKg', label)),
    restSeconds: nullableWholeNumber(obj, 'restSeconds', label),
  }
}

function ensureBackupLinks(data: HypertrophyOSBackup['data']): void {
  const workoutIds = new Set(data.workouts.map((w) => w.id))
  const workoutExerciseIds = new Set(data.workoutExercises.map((we) => we.id))
  const templateIds = new Set(data.workoutTemplates.map((t) => t.id))
  for (const we of data.workoutExercises) {
    if (!workoutIds.has(we.workoutId)) {
      throw new Error(`Backup exercise ${we.id} points to a missing workout.`)
    }
  }
  for (const set of data.exerciseSets) {
    if (!workoutExerciseIds.has(set.workoutExerciseId)) {
      throw new Error(`Backup set ${set.id} points to a missing workout exercise.`)
    }
  }
  for (const te of data.templateExercises) {
    if (!templateIds.has(te.templateId)) {
      throw new Error(`Backup template exercise ${te.id} points to a missing template.`)
    }
  }
}

export function normalizeHypertrophyOSBackup(value: unknown): HypertrophyOSBackup {
  const backup = asRecord(value, 'backup')
  if (backup.app !== BACKUP_APP) throw new Error('Backup is not a HypertrophyOS file.')
  // Membership check, not equality: every shipped version must stay restorable. v1 files predate
  // workout templates and have no template arrays, so they normalize to empty (coalesced below).
  if (
    typeof backup.version !== 'number' ||
    !(ACCEPTED_BACKUP_VERSIONS as readonly number[]).includes(backup.version)
  ) {
    throw new Error(`Unsupported HypertrophyOS backup version: ${String(backup.version)}.`)
  }
  const data = asRecord(backup.data, 'backup.data')
  const normalized: HypertrophyOSBackup = {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: validLoggedAt(finiteNumberField(backup, 'exportedAt', 'backup')),
    data: {
      settings: normalizeBackupSettings(data.settings ?? DEFAULT_SETTINGS),
      planConfig: normalizeBackupPlan(data.planConfig ?? DEFAULT_PLAN),
      workouts: tableArray(data, 'workouts', normalizeBackupWorkout),
      workoutExercises: tableArray(data, 'workoutExercises', normalizeBackupWorkoutExercise),
      exerciseSets: tableArray(data, 'exerciseSets', normalizeBackupSet),
      bodyMetrics: tableArray(data, 'bodyMetrics', normalizeBackupBodyMetric),
      // Absent on v1 files — coalesce instead of using the strict tableArray (which throws on a
      // missing key) so older backups restore with no templates.
      workoutTemplates: Array.isArray(data.workoutTemplates)
        ? tableArray(data, 'workoutTemplates', normalizeBackupTemplate)
        : [],
      templateExercises: Array.isArray(data.templateExercises)
        ? tableArray(data, 'templateExercises', normalizeBackupTemplateExercise)
        : [],
    },
  }
  ensureBackupLinks(normalized.data)
  return normalized
}

export function parseHypertrophyOSBackupJson(text: string): HypertrophyOSBackup {
  try {
    return normalizeHypertrophyOSBackup(JSON.parse(text) as unknown)
  } catch (err) {
    if (err instanceof SyntaxError) throw new Error('Backup file is not valid JSON.')
    throw err
  }
}

export async function exportHypertrophyOSBackup(): Promise<string> {
  const [
    settings,
    planConfig,
    workouts,
    workoutExercises,
    exerciseSets,
    bodyMetrics,
    workoutTemplates,
    templateExercises,
  ] = await Promise.all([
    getSettings(),
    getPlanConfig(),
    db.workouts.toArray(),
    db.workoutExercises.toArray(),
    db.exerciseSets.toArray(),
    db.bodyMetrics.toArray(),
    db.workoutTemplates.toArray(),
    db.templateExercises.toArray(),
  ])

  const backup: HypertrophyOSBackup = {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: Date.now(),
    data: {
      settings,
      planConfig,
      workouts: workouts.sort(
        (a, b) =>
          (a.startedAt ?? a.completedAt ?? 0) - (b.startedAt ?? b.completedAt ?? 0) ||
          a.id.localeCompare(b.id),
      ),
      workoutExercises: workoutExercises.sort(
        (a, b) =>
          a.workoutId.localeCompare(b.workoutId) ||
          a.orderIndex - b.orderIndex ||
          a.id.localeCompare(b.id),
      ),
      exerciseSets: exerciseSets.sort(
        (a, b) =>
          a.loggedAt - b.loggedAt ||
          a.workoutExerciseId.localeCompare(b.workoutExerciseId) ||
          a.setIndex - b.setIndex ||
          a.id.localeCompare(b.id),
      ),
      bodyMetrics: bodyMetrics.sort((a, b) => a.loggedAt - b.loggedAt || a.id.localeCompare(b.id)),
      workoutTemplates: workoutTemplates.sort(
        (a, b) => a.updatedAt - b.updatedAt || a.id.localeCompare(b.id),
      ),
      templateExercises: templateExercises.sort(
        (a, b) =>
          a.templateId.localeCompare(b.templateId) ||
          a.orderIndex - b.orderIndex ||
          a.id.localeCompare(b.id),
      ),
    },
  }
  return `${JSON.stringify(backup, null, 2)}\n`
}

export async function restoreHypertrophyOSBackup(text: string): Promise<BackupRestoreResult> {
  const backup = parseHypertrophyOSBackupJson(text)
  const {
    settings,
    planConfig,
    workouts,
    workoutExercises,
    exerciseSets,
    bodyMetrics,
    workoutTemplates,
    templateExercises,
  } = backup.data

  await db.transaction(
    'rw',
    [
      db.settings,
      db.planConfig,
      db.workouts,
      db.workoutExercises,
      db.exerciseSets,
      db.bodyMetrics,
      db.workoutTemplates,
      db.templateExercises,
    ],
    async () => {
      await db.exerciseSets.clear()
      await db.workoutExercises.clear()
      await db.workouts.clear()
      await db.bodyMetrics.clear()
      await db.templateExercises.clear()
      await db.workoutTemplates.clear()
      await db.settings.clear()
      await db.planConfig.clear()
      await db.settings.put(settings)
      await db.planConfig.put(planConfig)
      if (workouts.length > 0) await db.workouts.bulkPut(workouts)
      if (workoutExercises.length > 0) await db.workoutExercises.bulkPut(workoutExercises)
      if (exerciseSets.length > 0) await db.exerciseSets.bulkPut(exerciseSets)
      if (bodyMetrics.length > 0) await db.bodyMetrics.bulkPut(bodyMetrics)
      if (workoutTemplates.length > 0) await db.workoutTemplates.bulkPut(workoutTemplates)
      if (templateExercises.length > 0) await db.templateExercises.bulkPut(templateExercises)
    },
  )
  await syncBodyweightSettingFromLatestMetric()

  return {
    workoutsRestored: workouts.length,
    workoutExercisesRestored: workoutExercises.length,
    setsRestored: exerciseSets.length,
    bodyMetricsRestored: bodyMetrics.length,
    templatesRestored: workoutTemplates.length,
    templateExercisesRestored: templateExercises.length,
  }
}

// ---- CSV import ------------------------------------------------------------

export interface ImportResult {
  workoutsCreated: number
  setsImported: number
  unmatchedExercises: string[]
  rowsSkipped: number
}

/**
 * Build the full import record set in memory (pure — no DB access, so it's unit
 * testable). Sessions whose every exercise is unmatched are skipped entirely, so
 * no childless "ghost" 0/0/0 workout is ever persisted.
 */
export function buildImportRecords(sessions: GroupedSession[]): {
  workouts: Workout[]
  workoutExercises: WorkoutExercise[]
  exerciseSets: ExerciseSet[]
  unmatched: string[]
} {
  const workouts: Workout[] = []
  const workoutExercises: WorkoutExercise[] = []
  const exerciseSets: ExerciseSet[] = []
  const unmatched = new Set<string>()

  for (const session of sessions) {
    const workoutId = newId('w')
    const sessionWes: WorkoutExercise[] = []
    const sessionSets: ExerciseSet[] = []
    let orderIndex = 0
    for (const ex of session.exercises) {
      const match = findExerciseByName(ex.name)
      if (!match) {
        unmatched.add(ex.name)
        continue
      }
      const weId = newId('we')
      sessionWes.push({
        id: weId,
        workoutId,
        exerciseId: match.id,
        orderIndex: orderIndex++,
        isFocus: false,
        supersetGroup: null,
        targetSets: null,
        targetReps: null,
        targetWeightKg: null,
        restSeconds: null,
      })
      let setIndex = 0
      for (const r of ex.rows) sessionSets.push(rowToSet(weId, setIndex++, r))
    }
    // Skip a session where nothing matched — no childless ghost workout.
    if (sessionWes.length === 0) continue
    workouts.push({
      id: workoutId,
      name: sessionName(session.exercises.map((e) => e.name)),
      status: 'completed',
      source: 'import',
      startedAt: session.loggedAt,
      completedAt: session.loggedAt,
    })
    // Append without spread: a huge single session could exceed the arg-count limit.
    for (const we of sessionWes) workoutExercises.push(we)
    for (const s of sessionSets) exerciseSets.push(s)
  }
  return { workouts, workoutExercises, exerciseSets, unmatched: [...unmatched].sort() }
}

/** Import a portable workout CSV string into Workouts / WorkoutExercises / ExerciseSets. */
export async function importWorkoutCsv(text: string): Promise<ImportResult> {
  const { rows, rowsSkipped } = parseWorkoutCsvWithStats(text)
  const sessions = groupRowsIntoSessions(rows)
  const { workouts, workoutExercises, exerciseSets, unmatched } = buildImportRecords(sessions)

  // One atomic transaction, three bulkPut calls — far fewer round-trips than per-row.
  await db.transaction('rw', db.workouts, db.workoutExercises, db.exerciseSets, async () => {
    await db.workouts.bulkPut(workouts)
    await db.workoutExercises.bulkPut(workoutExercises)
    await db.exerciseSets.bulkPut(exerciseSets)
  })

  return {
    workoutsCreated: workouts.length,
    setsImported: exerciseSets.length,
    unmatchedExercises: unmatched,
    rowsSkipped,
  }
}

function rowToSet(weId: string, setIndex: number, r: ParsedSetRow): ExerciseSet {
  // Re-sanitize at the DB boundary even though csv.ts already validated, so the
  // import path is consistent with logSet/updateSet and resilient to parser changes.
  return {
    id: newId('s'),
    workoutExerciseId: weId,
    setIndex,
    reps: sanitizeNonNegative(r.reps),
    weightKg: sanitizeNonNegative(r.weightKg),
    durationS: sanitizeNonNegative(r.durationS),
    distanceM: sanitizeNonNegative(r.distanceM),
    incline: sanitizeFinite(r.incline),
    resistance: sanitizeNonNegative(r.resistance),
    isWarmup: r.isWarmup,
    note: r.note,
    multiplier: sanitizeMultiplier(r.multiplier),
    loggedAt: r.loggedAt,
  }
}

function sessionName(names: string[]): string {
  if (names.length === 0) return 'Workout'
  const first = findExerciseByName(names[0])
  // Name the session after the dominant region, fallback to a generic label.
  if (first && first.muscles[0]) {
    const region = first.muscles[0].muscleGroupId
    void region
  }
  return 'Imported Workout'
}

/** Export all logged sets back to the portable workout CSV format. */
export async function exportWorkoutsCsv(): Promise<string> {
  const sets = await db.exerciseSets.toArray()
  const weCache = new Map<string, string>() // workoutExerciseId -> exercise name
  const rows: ParsedSetRow[] = []
  for (const s of sets.sort((a, b) => a.loggedAt - b.loggedAt)) {
    let name = weCache.get(s.workoutExerciseId)
    if (name === undefined) {
      const we = await db.workoutExercises.get(s.workoutExerciseId)
      name = we ? getExerciseContent(we.exerciseId)?.name ?? we.exerciseId : 'Unknown'
      weCache.set(s.workoutExerciseId, name)
    }
    rows.push({
      date: formatExportDate(s.loggedAt),
      loggedAt: s.loggedAt,
      exercise: name,
      reps: s.reps,
      weightKg: s.weightKg,
      durationS: s.durationS,
      distanceM: s.distanceM,
      incline: s.incline,
      resistance: s.resistance,
      isWarmup: s.isWarmup,
      note: s.note,
      multiplier: s.multiplier,
    })
  }
  return toWorkoutCsv(rows)
}

/** Remove every imported workout (source = 'import'). */
export async function clearImportedWorkouts(): Promise<number> {
  const imported = await db.workouts.where('status').equals('completed').toArray()
  const toDelete = imported.filter((w) => w.source === 'import')
  for (const w of toDelete) await deleteWorkout(w.id)
  return toDelete.length
}
