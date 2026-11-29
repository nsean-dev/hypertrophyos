// IndexedDB persistence (Dexie). The logged set is the source of truth;
// bundled exercise content is in memory and local custom content is persisted here.
import Dexie, { type Table } from 'dexie'
import { clamp } from '../lib/num'
import { matchingBarbellPreset, PLATE_CONFIG, standardBarbellEquipmentKg } from '../lib/plates'
import { normalizeLimitationTags } from '../lib/limitations'
import { normalizeMachineStationProfiles } from '../lib/machineStations'
import { REST_TIMER_STORAGE_KEY } from '../lib/restTimerPersistence'
import { endRestSession } from '../lib/restSession'
import type {
  Workout,
  WorkoutExercise,
  ExerciseSet,
  SetSegment,
  Settings,
  PlanConfig,
  PlanMuscleFocus,
  BodyMetric,
  ProgressPhoto,
  GymProfile,
  GymEquipment,
  WorkoutTemplate,
  TemplateExercise,
  ProgramCycleOverride,
  Program,
  ExerciseFeedback,
  Exercise,
} from '../types'

export class WorkoutDB extends Dexie {
  workouts!: Table<Workout, string>
  workoutExercises!: Table<WorkoutExercise, string>
  exerciseSets!: Table<ExerciseSet, string>
  exerciseSetSegments!: Table<SetSegment, string>
  settings!: Table<Settings, string>
  planConfig!: Table<PlanConfig, string>
  bodyMetrics!: Table<BodyMetric, string>
  progressPhotos!: Table<ProgressPhoto, string>
  gymProfiles!: Table<GymProfile, string>
  gymEquipment!: Table<GymEquipment, string>
  programs!: Table<Program, string>
  workoutTemplates!: Table<WorkoutTemplate, string>
  templateExercises!: Table<TemplateExercise, string>
  programCycleOverrides!: Table<ProgramCycleOverride, string>
  exerciseFeedback!: Table<ExerciseFeedback, string>
  customExercises!: Table<Exercise, string>

  constructor(name = 'hypertrophyos') {
    super(name)
    this.version(1).stores({
      workouts: 'id, status, completedAt, startedAt',
      workoutExercises: 'id, workoutId, exerciseId, orderIndex',
      exerciseSets: 'id, workoutExerciseId, loggedAt',
      settings: 'id',
    })
    // v2: plan configuration for the workout generator (Phase 2).
    this.version(2).stores({ planConfig: 'id' })
    // v3: local body-composition snapshots (Phase 4 parity foundation).
    this.version(3).stores({ bodyMetrics: 'id, loggedAt' })
    // v4: reusable workout templates (saved workouts) — the Program foundation (Phase 4).
    // programId is indexed so a future Program can list its days as a keyed query.
    this.version(4).stores({
      workoutTemplates: 'id, updatedAt, programId',
      templateExercises: 'id, templateId, orderIndex',
    })
    // v5: named local gym/equipment profiles for P4 plan completeness.
    this.version(5).stores({
      gymProfiles: 'id, updatedAt',
      gymEquipment: 'id, gymProfileId, equipment',
    })
    // v6: local progress photos for P4 body-composition parity.
    this.version(6).stores({
      progressPhotos: 'id, takenAt, pose, createdAt',
    })
    // v7: structured programs composed from ordered workout templates.
    this.version(7).stores({
      programs: 'id, status, updatedAt',
    })
    // v8: durable exercise ratings and generator recommendation preferences.
    this.version(8).stores({
      exerciseFeedback: 'id, exerciseId, updatedAt',
    })
    // v9: user-owned custom exercises, kept separate from bundled content.
    this.version(9).stores({
      customExercises: 'id, name, category',
    })
    // v10: additive current-cycle prescription overlays for structured programs.
    this.version(10).stores({
      programCycleOverrides: 'id, programId, cycleIndex, [programId+cycleIndex], [programId+templateExerciseId]',
    })
    // v11: normalized follow-on bouts for drop/myo parent sets. This is additive: legacy rows need
    // no rewrite, and absent setType values continue to resolve through the existing inference path.
    this.version(11).stores({
      exerciseSetSegments: 'id, exerciseSetId, [exerciseSetId+segmentIndex]',
    })
  }
}

export const db = new WorkoutDB()
const LEGACY_DB_NAME = 'workout-app'

export const DEFAULT_SETTINGS: Settings = {
  id: 'singleton',
  units: 'lb',
  defaultRestSeconds: 90,
  bodyweightKg: 80,
  onboardingCompletedAt: null,
  hapticsEnabled: true,
}

const UNIT_VALUES = ['kg', 'lb'] as const
const EXPERIENCE_VALUES = ['beginner', 'intermediate', 'advanced'] as const
const TRAINING_SPLIT_VALUES = [
  'full_body',
  'upper_lower',
  'push_pull_legs',
  'push_pull_hinge_squat',
  'push_pull_legs_upper_lower',
] as const
const GOAL_VALUES = ['build_muscle', 'strength', 'endurance', 'general'] as const
const FITNESS_DISCIPLINE_VALUES = [
  'general_fitness',
  'bodybuilding',
  'powerlifting',
  'olympic_weightlifting',
] as const
const VARIABILITY_VALUES = ['consistent', 'balanced', 'varied'] as const

function enumOrDefault<T extends string>(
  value: unknown,
  values: readonly T[],
  fallback: T,
): T {
  return typeof value === 'string' && (values as readonly string[]).includes(value)
    ? value as T
    : fallback
}

function finiteOrDefault(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

/** Read normalized settings; readonly snapshots opt out of first-run default writes. */
export async function getSettings(
  { createIfMissing = true }: { createIfMissing?: boolean } = {},
): Promise<Settings> {
  const existing = await db.settings.get('singleton')
  if (existing) return clampSettings({ ...DEFAULT_SETTINGS, ...existing, id: 'singleton' })
  if (createIfMissing) await db.settings.put(DEFAULT_SETTINGS)
  return DEFAULT_SETTINGS
}

/** Clamp settings to sane ranges so bad input can't break the timer or load math. */
function clampSettings(input: Settings): Settings {
  // Apple Health is opt-in and stored only when on; anything else (absent, false, malformed) is off.
  const { appleHealthEnabled, ...s } = input
  const onboardingCompletedAt =
    s.onboardingCompletedAt == null || !Number.isFinite(s.onboardingCompletedAt)
      ? null
      : clamp(s.onboardingCompletedAt, 0, Number.MAX_SAFE_INTEGER)
  return {
    ...s,
    id: 'singleton',
    units: enumOrDefault(s.units, UNIT_VALUES, DEFAULT_SETTINGS.units),
    defaultRestSeconds: clamp(
      Math.round(finiteOrDefault(s.defaultRestSeconds, DEFAULT_SETTINGS.defaultRestSeconds)),
      0,
      3600,
    ),
    bodyweightKg: clamp(
      finiteOrDefault(s.bodyweightKg, DEFAULT_SETTINGS.bodyweightKg),
      0,
      1000,
    ),
    onboardingCompletedAt,
    hapticsEnabled: typeof s.hapticsEnabled === 'boolean'
      ? s.hapticsEnabled
      : DEFAULT_SETTINGS.hapticsEnabled,
    ...(appleHealthEnabled === true ? { appleHealthEnabled: true } : {}),
  }
}

export async function updateSettings(patch: Partial<Settings>): Promise<void> {
  // Read-modify-write inside one transaction to avoid lost updates on rapid edits.
  await db.transaction('rw', db.settings, async () => {
    const current = (await db.settings.get('singleton')) ?? DEFAULT_SETTINGS
    await db.settings.put(clampSettings({ ...current, ...patch, id: 'singleton' }))
  })
}

export const DEFAULT_PLAN: PlanConfig = {
  id: 'singleton',
  workoutsPerWeek: 4,
  scheduleDays: [1, 3, 5, 6],
  sessionDurationMin: 45,
  experience: 'intermediate',
  trainingSplit: 'push_pull_legs',
  goal: 'build_muscle',
  fitnessDiscipline: 'general_fitness',
  exerciseVariability: 'balanced',
  focusExercisesEnabled: true,
  focusExerciseIds: [],
  warmupSetsEnabled: true,
  circuitsSupersetsEnabled: false,
  timedIntervalsEnabled: false,
  cardioEnabled: false,
  stretchingEnabled: false,
  activeGymProfileId: null,
  equipment: [], // empty = no equipment restriction (all available)
  bodyweightOnly: false,
  focusMuscleTargets: [],
  deprioritizedMuscleGroupIds: [],
  limitationTags: [],
  limitationNotes: null,
  loadingIncrementKg: 2.5,
  availableWeightsKg: [],
  dumbbellWeightsKg: [],
  kettlebellWeightsKg: [],
  cableWeightsKg: [],
  machineWeightsKg: [],
  bandResistanceKg: [],
  machineStationProfiles: [],
  barWeightKg: PLATE_CONFIG.barKg,
  availablePlatesKg: PLATE_CONFIG.platesKg,
}

export const MAX_FOCUS_EXERCISES = 3

let legacyMigration: Promise<void> | null = null

async function hasUserData(target: WorkoutDB): Promise<boolean> {
  const [
    workouts,
    workoutExercises,
    exerciseSets,
    exerciseSetSegments,
    settings,
    planConfig,
    bodyMetrics,
    progressPhotos,
    gymProfiles,
    gymEquipment,
    programs,
    workoutTemplates,
    templateExercises,
    programCycleOverrides,
    exerciseFeedback,
    customExercises,
  ] = await Promise.all([
    target.workouts.count(),
    target.workoutExercises.count(),
    target.exerciseSets.count(),
    target.exerciseSetSegments.count(),
    target.settings.count(),
    target.planConfig.count(),
    target.bodyMetrics.count(),
    target.progressPhotos.count(),
    target.gymProfiles.count(),
    target.gymEquipment.count(),
    target.programs.count(),
    target.workoutTemplates.count(),
    target.templateExercises.count(),
    target.programCycleOverrides.count(),
    target.exerciseFeedback.count(),
    target.customExercises.count(),
  ])
  return (
    workouts +
      workoutExercises +
      exerciseSets +
      exerciseSetSegments +
      settings +
      planConfig +
      bodyMetrics +
      progressPhotos +
      gymProfiles +
      gymEquipment +
      programs +
      workoutTemplates +
      templateExercises +
      programCycleOverrides +
      exerciseFeedback +
      customExercises >
    0
  )
}

async function doMigrateLegacyDatabase(): Promise<void> {
  if (!(await Dexie.exists(LEGACY_DB_NAME))) return
  if (await hasUserData(db)) return

  const legacy = new WorkoutDB(LEGACY_DB_NAME)
  try {
    if (!(await hasUserData(legacy))) return
    const [
      workouts,
      workoutExercises,
      exerciseSets,
      exerciseSetSegments,
      settings,
      planConfig,
      bodyMetrics,
      progressPhotos,
      gymProfiles,
      gymEquipment,
      programs,
      workoutTemplates,
      templateExercises,
      programCycleOverrides,
      exerciseFeedback,
      customExercises,
    ] = await Promise.all([
      legacy.workouts.toArray(),
      legacy.workoutExercises.toArray(),
      legacy.exerciseSets.toArray(),
      legacy.exerciseSetSegments.toArray(),
      legacy.settings.toArray(),
      legacy.planConfig.toArray(),
      legacy.bodyMetrics.toArray(),
      legacy.progressPhotos.toArray(),
      legacy.gymProfiles.toArray(),
      legacy.gymEquipment.toArray(),
      legacy.programs.toArray(),
      legacy.workoutTemplates.toArray(),
      legacy.templateExercises.toArray(),
      legacy.programCycleOverrides.toArray(),
      legacy.exerciseFeedback.toArray(),
      legacy.customExercises.toArray(),
    ])

    await db.transaction(
      'rw',
      [
        db.workouts,
        db.workoutExercises,
        db.exerciseSets,
        db.exerciseSetSegments,
        db.settings,
        db.planConfig,
        db.bodyMetrics,
        db.progressPhotos,
        db.gymProfiles,
        db.gymEquipment,
        db.programs,
        db.workoutTemplates,
        db.templateExercises,
        db.programCycleOverrides,
        db.exerciseFeedback,
        db.customExercises,
      ],
      async () => {
        // Another tab may have created current-database data while the legacy tables
        // were being read. Keep the empty-destination check atomic with the copy so
        // stale legacy singleton rows cannot overwrite newer user settings.
        if (await hasUserData(db)) return

        if (workouts.length > 0) await db.workouts.bulkPut(workouts)
        if (workoutExercises.length > 0) await db.workoutExercises.bulkPut(workoutExercises)
        if (exerciseSets.length > 0) await db.exerciseSets.bulkPut(exerciseSets)
        if (exerciseSetSegments.length > 0) {
          await db.exerciseSetSegments.bulkPut(exerciseSetSegments)
        }
        if (settings.length > 0) {
          await db.settings.bulkPut(
            settings.map((s) => clampSettings({ ...DEFAULT_SETTINGS, ...s, id: 'singleton' })),
          )
        }
        if (planConfig.length > 0) {
          await db.planConfig.bulkPut(
            planConfig.map((p) => clampPlan({ ...DEFAULT_PLAN, ...p, id: 'singleton' })),
          )
        }
        if (bodyMetrics.length > 0) await db.bodyMetrics.bulkPut(bodyMetrics)
        if (progressPhotos.length > 0) await db.progressPhotos.bulkPut(progressPhotos)
        if (gymProfiles.length > 0) await db.gymProfiles.bulkPut(gymProfiles)
        if (gymEquipment.length > 0) await db.gymEquipment.bulkPut(gymEquipment)
        if (programs.length > 0) await db.programs.bulkPut(programs)
        if (workoutTemplates.length > 0) await db.workoutTemplates.bulkPut(workoutTemplates)
        if (templateExercises.length > 0) await db.templateExercises.bulkPut(templateExercises)
        if (programCycleOverrides.length > 0) await db.programCycleOverrides.bulkPut(programCycleOverrides)
        if (exerciseFeedback.length > 0) await db.exerciseFeedback.bulkPut(exerciseFeedback)
        if (customExercises.length > 0) await db.customExercises.bulkPut(customExercises)
      },
    )
  } finally {
    legacy.close()
  }
}

/** One-time pre-launch rebrand migration from the old IndexedDB database name. */
export function migrateLegacyDatabase(): Promise<void> {
  legacyMigration ??= doMigrateLegacyDatabase()
  return legacyMigration
}

/** Erase this origin's user-owned records without leaving a legacy copy to migrate back. */
export async function eraseLocalUserData(): Promise<void> {
  // The app's first-run migration may still be copying source rows when Settings opens.
  await migrateLegacyDatabase()

  // If browser storage refuses removal, do not report a complete wipe or remove the databases.
  // This key contains only an active timer deadline, duration, and workout id.
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(REST_TIMER_STORAGE_KEY)
  } catch {
    throw new Error('Could not clear local rest-timer storage. Clear this site’s browser data or retry.')
  }

  // Delete the older database first. If this fails, the current records remain available and a
  // later launch cannot silently copy old rows back into an otherwise empty current database.
  await Dexie.delete(LEGACY_DB_NAME)
  await db.delete()
  // Settings reloads immediately after this resolves; finish the queued bridge call first.
  await endRestSession()
}

/** Read normalized plan config; readonly snapshots opt out of first-run default writes. */
export async function getPlanConfig(
  { createIfMissing = true }: { createIfMissing?: boolean } = {},
): Promise<PlanConfig> {
  const existing = await db.planConfig.get('singleton')
  if (existing) return clampPlan({ ...DEFAULT_PLAN, ...existing, id: 'singleton' })
  if (createIfMissing) await db.planConfig.put(DEFAULT_PLAN)
  return DEFAULT_PLAN
}

function planBool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}

function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function uniqueWholeNumbers(
  value: unknown,
  min: number,
  max: number,
  limit: number,
  fallback: number[] = [],
): number[] {
  if (!Array.isArray(value)) return fallback
  const seen = new Set<number>()
  for (const item of value) {
    const n = finiteNumber(item)
    if (n == null) continue
    const whole = Math.round(n)
    if (whole < min || whole > max) continue
    seen.add(whole)
    if (seen.size >= limit) break
  }
  const out = [...seen].sort((a, b) => a - b)
  return out.length > 0 ? out : fallback
}

function clampPlanFocus(value: unknown): PlanMuscleFocus[] {
  if (!Array.isArray(value)) return []
  const out: PlanMuscleFocus[] = []
  const seen = new Set<number>()
  let remaining = 5
  for (const item of value) {
    if (typeof item !== 'object' || item == null || Array.isArray(item)) continue
    const record = item as Partial<PlanMuscleFocus>
    const muscleGroupId = finiteNumber(record.muscleGroupId)
    const points = finiteNumber(record.points)
    if (muscleGroupId == null || points == null) continue
    const id = Math.round(muscleGroupId)
    if (id < 1 || id > 14 || seen.has(id) || remaining <= 0) continue
    const safePoints = clamp(Math.round(points), 1, remaining)
    out.push({ muscleGroupId: id, points: safePoints })
    seen.add(id)
    remaining -= safePoints
  }
  return out.sort((a, b) => a.muscleGroupId - b.muscleGroupId)
}

function clampNote(value: unknown): string | null {
  return typeof value === 'string' ? value.trim() || null : null
}

function clampFocusExerciseIds(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  for (const item of value) {
    if (typeof item !== 'string') continue
    const id = item.trim()
    if (!id) continue
    seen.add(id)
    if (seen.size >= MAX_FOCUS_EXERCISES) break
  }
  return [...seen]
}

function clampEquipment(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  for (const item of value) {
    if (typeof item !== 'string') continue
    const equipment = item.trim()
    if (equipment) seen.add(equipment)
  }
  return [...seen]
}

function roundKg(value: number): number {
  return Math.round(value * 1000) / 1000
}

function clampLoadingIncrement(value: unknown): number {
  const n = finiteNumber(value)
  return n == null ? DEFAULT_PLAN.loadingIncrementKg : clamp(roundKg(n), 0.25, 50)
}

function clampAvailableWeights(value: unknown): number[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<number>()
  for (const item of value) {
    const n = finiteNumber(item)
    if (n == null || n <= 0 || n > 1000) continue
    seen.add(roundKg(n))
  }
  return [...seen].sort((a, b) => a - b)
}

function clampBarWeight(value: unknown): number {
  const n = finiteNumber(value)
  return n == null ? DEFAULT_PLAN.barWeightKg : clamp(roundKg(n), 1, 100)
}

function clampAvailablePlates(value: unknown): number[] {
  if (!Array.isArray(value)) return DEFAULT_PLAN.availablePlatesKg
  const seen = new Set<number>()
  for (const item of value) {
    const n = finiteNumber(item)
    if (n == null || n <= 0 || n > 100) continue
    seen.add(roundKg(n))
  }
  const out = [...seen].sort((a, b) => b - a)
  return out.length > 0 ? out : DEFAULT_PLAN.availablePlatesKg
}

/** Clamp plan numerics to sane ranges so bad input can't break generation. */
function clampPlan(input: PlanConfig): PlanConfig {
  // Optional and stored only when valid; anything else means no preference.
  const { equipmentPreference, ...p } = input
  const focusMuscleTargets = clampPlanFocus(p.focusMuscleTargets)
  const focusIds = new Set(focusMuscleTargets.map((item) => item.muscleGroupId))
  return {
    ...p,
    id: 'singleton',
    workoutsPerWeek: clamp(
      Math.round(finiteOrDefault(p.workoutsPerWeek, DEFAULT_PLAN.workoutsPerWeek)),
      1,
      14,
    ),
    scheduleDays: uniqueWholeNumbers(p.scheduleDays, 0, 6, 7, DEFAULT_PLAN.scheduleDays),
    sessionDurationMin: clamp(
      Math.round(finiteOrDefault(p.sessionDurationMin, DEFAULT_PLAN.sessionDurationMin)),
      10,
      180,
    ),
    experience: enumOrDefault(p.experience, EXPERIENCE_VALUES, DEFAULT_PLAN.experience),
    trainingSplit: enumOrDefault(
      p.trainingSplit,
      TRAINING_SPLIT_VALUES,
      DEFAULT_PLAN.trainingSplit,
    ),
    goal: enumOrDefault(p.goal, GOAL_VALUES, DEFAULT_PLAN.goal),
    fitnessDiscipline: enumOrDefault(
      p.fitnessDiscipline,
      FITNESS_DISCIPLINE_VALUES,
      DEFAULT_PLAN.fitnessDiscipline,
    ),
    exerciseVariability: enumOrDefault(
      p.exerciseVariability,
      VARIABILITY_VALUES,
      DEFAULT_PLAN.exerciseVariability,
    ),
    focusExercisesEnabled: planBool(p.focusExercisesEnabled, DEFAULT_PLAN.focusExercisesEnabled),
    focusExerciseIds: clampFocusExerciseIds(p.focusExerciseIds),
    warmupSetsEnabled: planBool(p.warmupSetsEnabled, DEFAULT_PLAN.warmupSetsEnabled),
    circuitsSupersetsEnabled: planBool(
      p.circuitsSupersetsEnabled,
      DEFAULT_PLAN.circuitsSupersetsEnabled,
    ),
    timedIntervalsEnabled: planBool(p.timedIntervalsEnabled, DEFAULT_PLAN.timedIntervalsEnabled),
    cardioEnabled: planBool(p.cardioEnabled, DEFAULT_PLAN.cardioEnabled),
    stretchingEnabled: planBool(p.stretchingEnabled, DEFAULT_PLAN.stretchingEnabled),
    activeGymProfileId: clampNote(p.activeGymProfileId),
    equipment: clampEquipment(p.equipment),
    bodyweightOnly: planBool(p.bodyweightOnly, DEFAULT_PLAN.bodyweightOnly),
    focusMuscleTargets,
    deprioritizedMuscleGroupIds: uniqueWholeNumbers(p.deprioritizedMuscleGroupIds, 1, 14, 5)
      .filter((id) => !focusIds.has(id)),
    limitationTags: normalizeLimitationTags(p.limitationTags),
    limitationNotes: clampNote(p.limitationNotes),
    loadingIncrementKg: clampLoadingIncrement(p.loadingIncrementKg),
    availableWeightsKg: clampAvailableWeights(p.availableWeightsKg),
    dumbbellWeightsKg: clampAvailableWeights(p.dumbbellWeightsKg),
    kettlebellWeightsKg: clampAvailableWeights(p.kettlebellWeightsKg),
    cableWeightsKg: clampAvailableWeights(p.cableWeightsKg),
    machineWeightsKg: clampAvailableWeights(p.machineWeightsKg),
    bandResistanceKg: clampAvailableWeights(p.bandResistanceKg),
    machineStationProfiles: normalizeMachineStationProfiles(p.machineStationProfiles),
    barWeightKg: clampBarWeight(p.barWeightKg),
    availablePlatesKg: clampAvailablePlates(p.availablePlatesKg),
    ...(equipmentPreference === 'free_weights' || equipmentPreference === 'machines'
      ? { equipmentPreference }
      : {}),
  }
}

export async function updatePlanConfig(patch: Partial<PlanConfig>): Promise<void> {
  await db.transaction('rw', db.planConfig, async () => {
    const current = { ...DEFAULT_PLAN, ...(await db.planConfig.get('singleton')), id: 'singleton' }
    await db.planConfig.put(clampPlan({ ...current, ...patch, id: 'singleton' }))
  })
}

/** Finish first-run setup without ever exposing a completion marker for an unsaved plan. */
export async function completeOnboarding(
  planPatch: Partial<PlanConfig>,
  settingsPatch: Pick<Settings, 'units' | 'bodyweightKg'>,
): Promise<void> {
  await db.transaction('rw', db.planConfig, db.settings, async () => {
    const currentPlan = { ...DEFAULT_PLAN, ...(await db.planConfig.get('singleton')), id: 'singleton' }
    const currentSettings = (await db.settings.get('singleton')) ?? DEFAULT_SETTINGS
    // A pounds lifter gets pound plates. Only replaces the untouched kg defaults, so a restored or
    // hand-edited barbell setup is never overwritten.
    const barbellPreset =
      settingsPatch.units === 'lb' && matchingBarbellPreset(currentPlan) === 'kg'
        ? standardBarbellEquipmentKg('lb')
        : {}
    await db.planConfig.put(clampPlan({ ...currentPlan, ...barbellPreset, ...planPatch, id: 'singleton' }))
    await db.settings.put(clampSettings({
      ...currentSettings,
      ...settingsPatch,
      onboardingCompletedAt: Date.now(),
      id: 'singleton',
    }))
  })
}

let idCounter = 0
/** Monotonic, collision-resistant id for new records. */
export function newId(prefix = 'id'): string {
  idCounter += 1
  return `${prefix}_${Date.now().toString(36)}_${idCounter.toString(36)}_${Math.floor(
    Math.random() * 1e6,
  ).toString(36)}`
}
