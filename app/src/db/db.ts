// IndexedDB persistence (Dexie). The logged set is the source of truth;
// static exercise content lives in memory (see content.ts).
import Dexie, { type Table } from 'dexie'
import { clamp } from '../lib/num'
import type { Workout, WorkoutExercise, ExerciseSet, Settings, PlanConfig, BodyMetric } from '../types'

export class WorkoutDB extends Dexie {
  workouts!: Table<Workout, string>
  workoutExercises!: Table<WorkoutExercise, string>
  exerciseSets!: Table<ExerciseSet, string>
  settings!: Table<Settings, string>
  planConfig!: Table<PlanConfig, string>
  bodyMetrics!: Table<BodyMetric, string>

  constructor() {
    super('workout-app')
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
  }
}

export const db = new WorkoutDB()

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
  equipment: [], // empty = no equipment restriction (all available)
  bodyweightOnly: false,
}

/** Read plan config, creating defaults on first run. */
export async function getPlanConfig(): Promise<PlanConfig> {
  const existing = await db.planConfig.get('singleton')
  if (existing) return existing
  await db.planConfig.put(DEFAULT_PLAN)
  return DEFAULT_PLAN
}

/** Clamp plan numerics to sane ranges so bad input can't break generation. */
function clampPlan(p: PlanConfig): PlanConfig {
  return {
    ...p,
    id: 'singleton',
    workoutsPerWeek: clamp(Math.round(p.workoutsPerWeek), 1, 14),
    sessionDurationMin: clamp(Math.round(p.sessionDurationMin), 10, 180),
    equipment: Array.isArray(p.equipment) ? p.equipment : [],
  }
}

export async function updatePlanConfig(patch: Partial<PlanConfig>): Promise<void> {
  await db.transaction('rw', db.planConfig, async () => {
    const current = (await db.planConfig.get('singleton')) ?? DEFAULT_PLAN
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
