import { useLiveQuery } from 'dexie-react-hooks'
import { db, DEFAULT_SETTINGS, DEFAULT_PLAN } from '../db/db'
import { getExercise } from '../db/content'
import { computeRecovery, RECOVERY_CONFIG } from '../engines/recovery'
import {
  computeStrength,
  computeStrengthSeries,
  computeMuscleScoreSeries,
  computeExercise1RMSeries,
  STRENGTH_CONFIG,
  type StrengthScores,
  type StrengthPoint,
  type SeriesPoint,
} from '../engines/strength'
import {
  computeWeeklyTargetHistory,
  computeWeeklyTargets,
  weekBounds,
  type MuscleTargetProgress,
  type WeeklyTargetSummary,
} from '../engines/targets'
import { computeAchievements, type Achievements } from '../engines/achievements'
import {
  selectPreviousExercisePerformance,
  type PreviousExerciseCandidate,
  type PreviousExercisePerformance,
} from '../lib/previousPerformance'
import { selectAnalyticsSets } from '../lib/analyticsScope'
import { filterSetsAt } from '../lib/historyTime'
import { summarizeTopExercises, type TopExerciseSummary } from '../lib/exerciseInsights'
import { summarizeVolumeMix, type VolumeMixSummary } from '../lib/volume'
import type { Settings, MuscleRecoveryState, PlanConfig, ExerciseSet, WorkoutExercise } from '../types'

const DAY_MS = 86_400_000

/** Build a workoutExerciseId -> exerciseId map for a set of sets (one bulk read). */
async function exerciseMapFor(sets: ExerciseSet[]): Promise<Map<string, string>> {
  const weIds = [...new Set(sets.map((s) => s.workoutExerciseId))]
  const wes = await db.workoutExercises.bulkGet(weIds)
  const map = new Map<string, string>()
  for (const we of wes) if (we) map.set(we.id, we.exerciseId)
  return map
}

/**
 * Read logged sets for an analytics scope. An omitted program id means all logged sets; a null
 * id means an explicitly selected but unavailable active program and returns an empty scope.
 */
export async function loadAnalyticsSets(
  programId: string | null | undefined,
  minLoggedAt?: number,
): Promise<ExerciseSet[]> {
  if (programId === null) return []

  const now = Date.now()
  const queriedSets = minLoggedAt == null
    ? await db.exerciseSets.toArray()
    : await db.exerciseSets.where('loggedAt').aboveOrEqual(minLoggedAt).toArray()
  const sets = filterSetsAt(queriedSets, now)
  if (programId === undefined) return sets

  const [workouts, workoutExercises] = await Promise.all([
    db.workouts.toArray(),
    db.workoutExercises.toArray(),
  ])
  return selectAnalyticsSets(sets, workoutExercises, workouts, programId)
}

/**
 * Reactive settings; returns defaults until the row exists.
 * Read-only — never writes inside the liveQuery context (Dexie forbids that).
 */
export function useSettings(): Settings {
  const settings = useLiveQuery(() => db.settings.get('singleton'), [])
  return settings ? { ...DEFAULT_SETTINGS, ...settings, id: 'singleton' } : DEFAULT_SETTINGS
}

/** Reactive plan config; returns defaults until the row exists. */
export function usePlanConfig(): PlanConfig {
  const plan = useLiveQuery(() => db.planConfig.get('singleton'), [])
  return plan ? { ...DEFAULT_PLAN, ...plan, id: 'singleton' } : DEFAULT_PLAN
}

/** Latest completed same-exercise performance, excluding the active workout itself. */
export function usePreviousExercisePerformance(
  workoutExercise: Pick<WorkoutExercise, 'id' | 'workoutId' | 'exerciseId'>,
): PreviousExercisePerformance | null | undefined {
  return useLiveQuery(async () => {
    const now = Date.now()
    const relatedSlots = await db.workoutExercises
      .where('exerciseId')
      .equals(workoutExercise.exerciseId)
      .toArray()
    const candidatesByWorkout = new Map<string, PreviousExerciseCandidate>()

    for (const slot of relatedSlots) {
      if (slot.id === workoutExercise.id || slot.workoutId === workoutExercise.workoutId) continue
      const workout = await db.workouts.get(slot.workoutId)
      if (!workout || workout.status !== 'completed') continue
      const sets = await db.exerciseSets.where('workoutExerciseId').equals(slot.id).sortBy('setIndex')
      if (sets.length === 0) continue
      const existing = candidatesByWorkout.get(workout.id)
      if (existing) existing.sets.push(...sets)
      else candidatesByWorkout.set(workout.id, { workout, sets: [...sets] })
    }

    const candidates = [...candidatesByWorkout.values()]
    for (const candidate of candidates) {
      candidate.sets.sort((a, b) => a.loggedAt - b.loggedAt || a.setIndex - b.setIndex)
    }
    return selectPreviousExercisePerformance(candidates, workoutExercise.workoutId, now)
  }, [workoutExercise.exerciseId, workoutExercise.id, workoutExercise.workoutId])
}

/**
 * Reactive per-muscle recovery state, recomputed whenever sets change. Loads only
 * the capacity window of recent sets (not the whole log). undefined while resolving.
 */
export function useRecovery(): MuscleRecoveryState[] | undefined {
  const settings = useSettings()
  const plan = usePlanConfig()
  return useLiveQuery(async () => {
    const now = Date.now()
    const sets = await db.exerciseSets.where('loggedAt').aboveOrEqual(now - RECOVERY_CONFIG.capacityWindowDays * DAY_MS).toArray()
    const map = await exerciseMapFor(sets)
    return computeRecovery(sets, map, {
      now,
      bodyweightKg: settings.bodyweightKg,
      experience: plan.experience,
    })
  }, [settings.bodyweightKg, plan.experience])
}

/** Reactive strength scores (est-1RM, per-muscle, overall). undefined while resolving. */
export function useStrength(programId?: string | null): StrengthScores | undefined {
  const settings = useSettings()
  return useLiveQuery(async () => {
    const now = Date.now()
    const sets = await loadAnalyticsSets(programId, now - STRENGTH_CONFIG.recencyWindowDays * DAY_MS)
    const map = await exerciseMapFor(sets)
    return computeStrength(sets, map, { now, bodyweightKg: settings.bodyweightKg })
  }, [settings.bodyweightKg, programId])
}

/** Reactive weekly per-muscle set targets for the current week. undefined while resolving. */
export function useWeeklyTargets(programId?: string | null):
  | { muscles: MuscleTargetProgress[]; overallPct: number }
  | undefined {
  const plan = usePlanConfig()
  return useLiveQuery(async () => {
    const { start, end } = weekBounds(Date.now())
    const sets = await loadAnalyticsSets(programId, start)
    const map = await exerciseMapFor(sets)
    return computeWeeklyTargets(sets, map, { weekStart: start, weekEnd: end, goal: plan.goal })
  }, [plan.goal, programId])
}

/** Reactive current-week external-load versus bodyweight-proxy volume for a dashboard scope. */
export function useVolumeMix(programId?: string | null): VolumeMixSummary | undefined {
  const settings = useSettings()
  return useLiveQuery(async () => {
    const { start } = weekBounds(Date.now())
    const sets = await loadAnalyticsSets(programId, start)
    const map = await exerciseMapFor(sets)
    return summarizeVolumeMix(sets, map, settings.bodyweightKg)
  }, [settings.bodyweightKg, programId])
}

/** Reactive current-week top exercises, ranked by derived volume for a dashboard scope. */
export function useTopExercises(programId?: string | null): TopExerciseSummary[] | undefined {
  const settings = useSettings()
  return useLiveQuery(async () => {
    const { start } = weekBounds(Date.now())
    const sets = await loadAnalyticsSets(programId, start)
    const exerciseIdByWe = await exerciseMapFor(sets)
    const exerciseNameById = new Map<string, string>()
    for (const exerciseId of new Set(exerciseIdByWe.values())) {
      const exercise = getExercise(exerciseId)
      if (exercise) exerciseNameById.set(exerciseId, exercise.name)
    }
    return summarizeTopExercises(sets, exerciseIdByWe, exerciseNameById, settings.bodyweightKg)
  }, [settings.bodyweightKg, programId])
}

/** Reactive recent weekly target summaries, newest first. undefined while resolving. */
export function useWeeklyTargetHistory(
  weeks = 6,
  programId?: string | null,
): WeeklyTargetSummary[] | undefined {
  const plan = usePlanConfig()
  return useLiveQuery(async () => {
    const { start } = weekBounds(Date.now())
    const oldestStart = start - Math.max(0, weeks - 1) * 7 * DAY_MS
    const sets = await loadAnalyticsSets(programId, oldestStart)
    const map = await exerciseMapFor(sets)
    return computeWeeklyTargetHistory(sets, map, {
      latestWeekStart: start,
      weeks,
      goal: plan.goal,
    })
  }, [plan.goal, weeks, programId])
}

/** Reactive active-training-day overall-strength trend over the selected week window. */
export function useStrengthSeries(
  weeks = 16,
  programId?: string | null,
): StrengthPoint[] | undefined {
  const settings = useSettings()
  return useLiveQuery(async () => {
    const now = Date.now()
    // Each active-day point uses its own trailing recency window, so load that much extra.
    const backDays = weeks * 7 + STRENGTH_CONFIG.recencyWindowDays
    const sets = await loadAnalyticsSets(programId, now - backDays * DAY_MS)
    const map = await exerciseMapFor(sets)
    return computeStrengthSeries(sets, map, { now, bodyweightKg: settings.bodyweightKg, weeks })
  }, [settings.bodyweightKg, weeks, programId])
}

/** Reactive active-training-day score trend for one muscle group over `weeks`. */
export function useMuscleScoreSeries(muscleId: number, weeks: number): SeriesPoint[] | undefined {
  const settings = useSettings()
  return useLiveQuery(async () => {
    const now = Date.now()
    const backDays = weeks * 7 + STRENGTH_CONFIG.recencyWindowDays
    const sets = await db.exerciseSets.where('loggedAt').aboveOrEqual(now - backDays * DAY_MS).toArray()
    const map = await exerciseMapFor(sets)
    return computeMuscleScoreSeries(sets, map, muscleId, { now, bodyweightKg: settings.bodyweightKg, weeks })
  }, [settings.bodyweightKg, muscleId, weeks])
}

/** Reactive active-training-day est-1RM trend for one exercise over `weeks`. */
export function useExercise1RMSeries(exerciseId: string | undefined, weeks: number): SeriesPoint[] | undefined {
  const settings = useSettings()
  return useLiveQuery(async () => {
    if (!exerciseId) return []
    const now = Date.now()
    const backDays = weeks * 7 + STRENGTH_CONFIG.recencyWindowDays
    const sets = await db.exerciseSets.where('loggedAt').aboveOrEqual(now - backDays * DAY_MS).toArray()
    const map = await exerciseMapFor(sets)
    return computeExercise1RMSeries(sets, map, exerciseId, { now, bodyweightKg: settings.bodyweightKg, weeks })
  }, [settings.bodyweightKg, exerciseId, weeks])
}

/** Reactive achievements (total workouts, streak, weekly goal, badges). */
export function useAchievements(): Achievements | undefined {
  const plan = usePlanConfig()
  return useLiveQuery(async () => {
    const workouts = await db.workouts.where('status').equals('completed').toArray()
    return computeAchievements(workouts, { workoutsPerWeek: plan.workoutsPerWeek, now: Date.now() })
  }, [plan.workoutsPerWeek])
}
