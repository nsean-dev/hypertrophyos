// IndexedDB persistence (Dexie). The logged set is the source of truth;
// static exercise content lives in memory (see content.ts).
import Dexie, { type Table } from 'dexie'
import { clamp } from '../lib/num'
import type {
  Workout,
  WorkoutExercise,
  ExerciseSet,
  Settings,
  PlanConfig,
  BodyMetric,
  WorkoutTemplate,
  TemplateExercise,
} from '../types'

export class WorkoutDB extends Dexie {
  workouts!: Table<Workout, string>
  workoutExercises!: Table<WorkoutExercise, string>
  exerciseSets!: Table<ExerciseSet, string>
  settings!: Table<Settings, string>
  planConfig!: Table<PlanConfig, string>
  bodyMetrics!: Table<BodyMetric, string>
  workoutTemplates!: Table<WorkoutTemplate, string>
  templateExercises!: Table<TemplateExercise, string>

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
  }
}

export const db = new WorkoutDB()
const LEGACY_DB_NAME = 'workout-app'

export const DEFAULT_SETTINGS: Settings = {
  id: 'singleton',
  units: 'kg',
  defaultRestSeconds: 90,
  bodyweightKg: 80,
  onboardingCompletedAt: null,
}

/** Read settings, creating defaults on first run. */
export async function getSettings(): Promise<Settings> {
  const existing = await db.settings.get('singleton')
  if (existing) return clampSettings({ ...DEFAULT_SETTINGS, ...existing, id: 'singleton' })
  await db.settings.put(DEFAULT_SETTINGS)
  return DEFAULT_SETTINGS
}

/** Clamp settings to sane ranges so bad input can't break the timer or load math. */
function clampSettings(s: Settings): Settings {
  const onboardingCompletedAt =
    s.onboardingCompletedAt == null || !Number.isFinite(s.onboardingCompletedAt)
      ? null
      : clamp(s.onboardingCompletedAt, 0, Number.MAX_SAFE_INTEGER)
  return {
    ...s,
    id: 'singleton',
    defaultRestSeconds: clamp(Math.round(s.defaultRestSeconds), 0, 3600),
    bodyweightKg: clamp(s.bodyweightKg, 0, 1000),
    onboardingCompletedAt,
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
  sessionDurationMin: 45,
  experience: 'intermediate',
  trainingSplit: 'push_pull_legs',
  goal: 'build_muscle',
  exerciseVariability: 'balanced',
  focusExercisesEnabled: true,
  warmupSetsEnabled: true,
  circuitsSupersetsEnabled: false,
  timedIntervalsEnabled: false,
  cardioEnabled: false,
  stretchingEnabled: false,
  equipment: [], // empty = no equipment restriction (all available)
  bodyweightOnly: false,
}

let legacyMigration: Promise<void> | null = null

async function hasUserData(target: WorkoutDB): Promise<boolean> {
  const [
    workouts,
    workoutExercises,
    exerciseSets,
    settings,
    planConfig,
    bodyMetrics,
    workoutTemplates,
    templateExercises,
  ] = await Promise.all([
    target.workouts.count(),
    target.workoutExercises.count(),
    target.exerciseSets.count(),
    target.settings.count(),
    target.planConfig.count(),
    target.bodyMetrics.count(),
    target.workoutTemplates.count(),
    target.templateExercises.count(),
  ])
  return (
    workouts +
      workoutExercises +
      exerciseSets +
      settings +
      planConfig +
      bodyMetrics +
      workoutTemplates +
      templateExercises >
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
      settings,
      planConfig,
      bodyMetrics,
      workoutTemplates,
      templateExercises,
    ] = await Promise.all([
      legacy.workouts.toArray(),
      legacy.workoutExercises.toArray(),
      legacy.exerciseSets.toArray(),
      legacy.settings.toArray(),
      legacy.planConfig.toArray(),
      legacy.bodyMetrics.toArray(),
      legacy.workoutTemplates.toArray(),
      legacy.templateExercises.toArray(),
    ])

    await db.transaction(
      'rw',
      [
        db.workouts,
        db.workoutExercises,
        db.exerciseSets,
        db.settings,
        db.planConfig,
        db.bodyMetrics,
        db.workoutTemplates,
        db.templateExercises,
      ],
      async () => {
        if (workouts.length > 0) await db.workouts.bulkPut(workouts)
        if (workoutExercises.length > 0) await db.workoutExercises.bulkPut(workoutExercises)
        if (exerciseSets.length > 0) await db.exerciseSets.bulkPut(exerciseSets)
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
        if (workoutTemplates.length > 0) await db.workoutTemplates.bulkPut(workoutTemplates)
        if (templateExercises.length > 0) await db.templateExercises.bulkPut(templateExercises)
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

/** Read plan config, creating defaults on first run. */
export async function getPlanConfig(): Promise<PlanConfig> {
  const existing = await db.planConfig.get('singleton')
  if (existing) return clampPlan({ ...DEFAULT_PLAN, ...existing, id: 'singleton' })
  await db.planConfig.put(DEFAULT_PLAN)
  return DEFAULT_PLAN
}

function planBool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}

/** Clamp plan numerics to sane ranges so bad input can't break generation. */
function clampPlan(p: PlanConfig): PlanConfig {
  return {
    ...p,
    id: 'singleton',
    workoutsPerWeek: clamp(Math.round(p.workoutsPerWeek), 1, 14),
    sessionDurationMin: clamp(Math.round(p.sessionDurationMin), 10, 180),
    focusExercisesEnabled: planBool(p.focusExercisesEnabled, DEFAULT_PLAN.focusExercisesEnabled),
    warmupSetsEnabled: planBool(p.warmupSetsEnabled, DEFAULT_PLAN.warmupSetsEnabled),
    circuitsSupersetsEnabled: planBool(
      p.circuitsSupersetsEnabled,
      DEFAULT_PLAN.circuitsSupersetsEnabled,
    ),
    timedIntervalsEnabled: planBool(p.timedIntervalsEnabled, DEFAULT_PLAN.timedIntervalsEnabled),
    cardioEnabled: planBool(p.cardioEnabled, DEFAULT_PLAN.cardioEnabled),
    stretchingEnabled: planBool(p.stretchingEnabled, DEFAULT_PLAN.stretchingEnabled),
    equipment: Array.isArray(p.equipment) ? p.equipment : [],
    bodyweightOnly: planBool(p.bodyweightOnly, DEFAULT_PLAN.bodyweightOnly),
  }
}

export async function updatePlanConfig(patch: Partial<PlanConfig>): Promise<void> {
  await db.transaction('rw', db.planConfig, async () => {
    const current = { ...DEFAULT_PLAN, ...(await db.planConfig.get('singleton')), id: 'singleton' }
    await db.planConfig.put(clampPlan({ ...current, ...patch, id: 'singleton' }))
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
