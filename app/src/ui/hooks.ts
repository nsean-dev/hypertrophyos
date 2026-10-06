import { useLiveQuery } from 'dexie-react-hooks'
import { useAnalyticsQuery } from './useAnalyticsQuery'
import { db, DEFAULT_SETTINGS, DEFAULT_PLAN } from '../db/db'
import { setSegmentsBySet } from '../db/operations'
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
import { GENERATOR_CONFIG, exerciseTimestampsByIdFromHistory } from '../engines/generator'
import { buildPreviousExerciseCandidates, selectPreviousExercisePerformance, type PreviousExercisePerformance } from '../lib/previousPerformance'
import { selectAnalyticsSets } from '../lib/analyticsScope'
import { filterSetsAt } from '../lib/historyTime'
import { summarizeTopExercises, type TopExerciseSummary } from '../lib/exerciseInsights'
import { summarizeVolumeMix, type VolumeMixSummary } from '../lib/volume'
import type { ExerciseSet, MuscleRecoveryState, PlanConfig, Settings, Workout, WorkoutExercise } from '../types'

const DAY_MS = 86_400_000

/** Build a workoutExerciseId -> exerciseId map for a set of sets (one bulk read). */
async function exerciseMapFor(sets: ExerciseSet[]): Promise<Map<string, string>> {
  const weIds = [...new Set(sets.map((s) => s.workoutExerciseId))]
  const wes = await db.workoutExercises.bulkGet(weIds)
  const map = new Map<string, string>()
  for (const we of wes) if (we) map.set(we.id, we.exerciseId)
  return map
}

/** Build the exercise and owning-session maps needed by the recovery engine in one slot read. */
async function recoveryMapsFor(sets: ExerciseSet[]): Promise<{
  exerciseIdByWe: Map<string, string>
  workoutIdByWe: Map<string, string>
}> {
  const weIds = [...new Set(sets.map((set) => set.workoutExerciseId))]
  const workoutExercises = await db.workoutExercises.bulkGet(weIds)
  const exerciseIdByWe = new Map<string, string>()
  const workoutIdByWe = new Map<string, string>()
  for (const workoutExercise of workoutExercises) {
    if (!workoutExercise) continue
    exerciseIdByWe.set(workoutExercise.id, workoutExercise.exerciseId)
    workoutIdByWe.set(workoutExercise.id, workoutExercise.workoutId)
  }
  return { exerciseIdByWe, workoutIdByWe }
}

/**
 * Read logged sets for an analytics scope. An omitted program id means all logged sets; a null
 * id means an explicitly selected but unavailable active program and returns an empty scope.
 */
export async function loadAnalyticsSets(
  programId: string | null | undefined,
  minLoggedAt?: number,
  asOf = Date.now(),
): Promise<ExerciseSet[]> {
  if (programId === null) return []

  const queriedSets = minLoggedAt == null
    ? await db.exerciseSets.toArray()
    : await db.exerciseSets.where('loggedAt').aboveOrEqual(minLoggedAt).toArray()
  const sets = filterSetsAt(queriedSets, asOf)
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

/** Reactive timestamps used by replacement ranking; includes future rows for delayed eligibility. */
export function useRecentExerciseTimestamps(): ReadonlyMap<string, readonly number[]> | undefined {
  return useAnalyticsQuery(async () => {
    const now = Date.now()
    const cutoff = now - GENERATOR_CONFIG.recentExerciseWindowDays * DAY_MS
    const sets = (await db.exerciseSets.where('loggedAt').aboveOrEqual(cutoff).toArray())
      .filter((set) => !set.isWarmup && Number.isFinite(set.loggedAt) && set.loggedAt >= cutoff)
    const exerciseIdByWorkoutExercise = sets.length > 0
      ? await exerciseMapFor(sets)
      : new Map<string, string>()
    return exerciseTimestampsByIdFromHistory(sets, exerciseIdByWorkoutExercise, now)
  }, [])
}

/** Latest completed same-exercise performance, excluding the active workout itself. */
export function usePreviousExercisePerformance(
  workoutExercise: Pick<WorkoutExercise, 'id' | 'workoutId' | 'exerciseId'>,
): PreviousExercisePerformance | null | undefined {
  return useAnalyticsQuery(async () => {
    const now = Date.now()
    const relatedSlots = await db.workoutExercises
      .where('exerciseId')
      .equals(workoutExercise.exerciseId)
      .toArray()

    /*
     * Fetch in three queries, not two per historical occurrence.
     *
     * This hook renders on every ExerciseLogCard, so an active workout runs it once per exercise,
     * and it is a live query over `exerciseSets` - it re-runs every time a set is logged. It used
     * to loop over every past slot for the exercise issuing a `workouts.get` and an
     * `exerciseSets.where(...)` for each, so the query count was 2N per card and N grows with
     * every session the user has ever logged. Someone who has benched 200 times paid 400
     * round-trips per card, per logged set, to display one line of history.
     */
    const candidateSlots = relatedSlots.filter(
      (slot) => slot.id !== workoutExercise.id && slot.workoutId !== workoutExercise.workoutId,
    )
    const workoutIds = [...new Set(candidateSlots.map((slot) => slot.workoutId))]
    const slotIds = candidateSlots.map((slot) => slot.id)
    const [workoutRows, setRows] = await Promise.all([
      db.workouts.bulkGet(workoutIds),
      slotIds.length > 0
        ? db.exerciseSets.where('workoutExerciseId').anyOf(slotIds).toArray()
        : Promise.resolve([]),
    ])

    const workoutsById = new Map<string, Workout>()
    for (const workout of workoutRows) if (workout) workoutsById.set(workout.id, workout)
    const setsBySlotId = new Map<string, ExerciseSet[]>()
    for (const set of setRows) {
      const bucket = setsBySlotId.get(set.workoutExerciseId)
      if (bucket) bucket.push(set)
      else setsBySlotId.set(set.workoutExerciseId, [set])
    }

    const candidates = buildPreviousExerciseCandidates(candidateSlots, workoutsById, setsBySlotId, {
      id: workoutExercise.id,
      workoutId: workoutExercise.workoutId,
      exerciseId: workoutExercise.exerciseId,
    })
    return selectPreviousExercisePerformance(candidates, {
      currentWorkoutId: workoutExercise.workoutId,
      currentExerciseId: workoutExercise.exerciseId,
      asOf: now,
    })
  }, [workoutExercise.exerciseId, workoutExercise.id, workoutExercise.workoutId])
}

/**
 * Reactive per-muscle recovery state, recomputed whenever sets change. Loads only
 * the capacity window of recent sets (not the whole log). undefined while resolving.
 */
export interface RecoverySnapshot {
  asOf: number
  recovery: MuscleRecoveryState[]
}

export function useRecoverySnapshot(): RecoverySnapshot | undefined {
  const settings = useSettings()
  const plan = usePlanConfig()
  return useAnalyticsQuery(async () => {
    const now = Date.now()
    const sets = await loadAnalyticsSets(
      undefined,
      now - RECOVERY_CONFIG.capacityWindowDays * DAY_MS,
      now,
    )
    const [maps, segmentsBySet] = await Promise.all([
      recoveryMapsFor(sets),
      setSegmentsBySet(sets.map((set) => set.id)),
    ])
    return {
      asOf: now,
      recovery: computeRecovery(sets, maps.exerciseIdByWe, {
        now,
        bodyweightKg: settings.bodyweightKg,
        experience: plan.experience,
        workoutIdByWe: maps.workoutIdByWe,
        segmentsBySet,
      }),
    }
  }, [settings.bodyweightKg, plan.experience])
}

export function useRecovery(): MuscleRecoveryState[] | undefined {
  return useRecoverySnapshot()?.recovery
}

/** Reactive strength scores (est-1RM, per-muscle, overall). undefined while resolving. */
export function useStrength(programId?: string | null): StrengthScores | undefined {
  const settings = useSettings()
  return useAnalyticsQuery(async () => {
    const now = Date.now()
    const sets = await loadAnalyticsSets(programId, now - STRENGTH_CONFIG.recencyWindowDays * DAY_MS, now)
    const map = await exerciseMapFor(sets)
    return computeStrength(sets, map, { now, bodyweightKg: settings.bodyweightKg })
  }, [settings.bodyweightKg, programId])
}

/** Reactive weekly per-muscle set targets for the current week. undefined while resolving. */
export function useWeeklyTargets(programId?: string | null):
  | { muscles: MuscleTargetProgress[]; overallPct: number }
  | undefined {
  const plan = usePlanConfig()
  return useAnalyticsQuery(async () => {
    const now = Date.now()
    const { start, end } = weekBounds(now)
    const sets = await loadAnalyticsSets(programId, start, now)
    const map = await exerciseMapFor(sets)
    return computeWeeklyTargets(sets, map, { weekStart: start, weekEnd: end, goal: plan.goal })
  }, [plan.goal, programId])
}

/** Reactive current-week external-load versus bodyweight-proxy volume for a dashboard scope. */
export function useVolumeMix(programId?: string | null): VolumeMixSummary | undefined {
  const settings = useSettings()
  return useAnalyticsQuery(async () => {
    const now = Date.now()
    const { start } = weekBounds(now)
    const sets = await loadAnalyticsSets(programId, start, now)
    const [map, segmentsBySet] = await Promise.all([
      exerciseMapFor(sets),
      setSegmentsBySet(sets.map((set) => set.id)),
    ])
    return summarizeVolumeMix(sets, map, settings.bodyweightKg, segmentsBySet, now)
  }, [settings.bodyweightKg, programId])
}

/** Reactive current-week top exercises, ranked by derived volume for a dashboard scope. */
export function useTopExercises(programId?: string | null): TopExerciseSummary[] | undefined {
  const settings = useSettings()
  return useAnalyticsQuery(async () => {
    const now = Date.now()
    const { start } = weekBounds(now)
    const sets = await loadAnalyticsSets(programId, start, now)
    const exerciseIdByWe = await exerciseMapFor(sets)
    const exerciseNameById = new Map<string, string>()
    for (const exerciseId of new Set(exerciseIdByWe.values())) {
      const exercise = getExercise(exerciseId)
      if (exercise) exerciseNameById.set(exerciseId, exercise.name)
    }
    const segmentsBySet = await setSegmentsBySet(sets.map((set) => set.id))
    return summarizeTopExercises(sets, exerciseIdByWe, exerciseNameById, {
      bodyweightKg: settings.bodyweightKg,
      asOf: now,
      segmentsBySet,
    })
  }, [settings.bodyweightKg, programId])
}

/** Reactive recent weekly target summaries, newest first. undefined while resolving. */
export function useWeeklyTargetHistory(
  weeks = 6,
  programId?: string | null,
): WeeklyTargetSummary[] | undefined {
  const plan = usePlanConfig()
  return useAnalyticsQuery(async () => {
    const now = Date.now()
    const { start } = weekBounds(now)
    const oldestWeek = new Date(start)
    oldestWeek.setDate(oldestWeek.getDate() - Math.max(0, Math.floor(weeks) - 1) * 7)
    const oldestStart = oldestWeek.getTime()
    const sets = await loadAnalyticsSets(programId, oldestStart, now)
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
  return useAnalyticsQuery(async () => {
    const now = Date.now()
    // Each active-day point uses its own trailing recency window, so load that much extra.
    const backDays = weeks * 7 + STRENGTH_CONFIG.recencyWindowDays
    const sets = await loadAnalyticsSets(programId, now - backDays * DAY_MS, now)
    const map = await exerciseMapFor(sets)
    return computeStrengthSeries(sets, map, { now, bodyweightKg: settings.bodyweightKg, weeks })
  }, [settings.bodyweightKg, weeks, programId])
}

/** Reactive current score and active-day trend from one captured source snapshot. */
export function useStrengthTrend(
  weeks = 16,
  programId?: string | null,
): { strength: StrengthScores; series: StrengthPoint[] } | undefined {
  const settings = useSettings()
  return useAnalyticsQuery(async () => {
    const now = Date.now()
    const backDays = weeks * 7 + STRENGTH_CONFIG.recencyWindowDays
    const sets = await loadAnalyticsSets(programId, now - backDays * DAY_MS, now)
    const map = await exerciseMapFor(sets)
    return {
      strength: computeStrength(sets, map, { now, bodyweightKg: settings.bodyweightKg }),
      series: computeStrengthSeries(sets, map, { now, bodyweightKg: settings.bodyweightKg, weeks }),
    }
  }, [settings.bodyweightKg, weeks, programId])
}

/** Reactive active-training-day score trend for one muscle group over `weeks`. */
export function useMuscleScoreSeries(muscleId: number, weeks: number): SeriesPoint[] | undefined {
  const settings = useSettings()
  return useAnalyticsQuery(async () => {
    const now = Date.now()
    const backDays = weeks * 7 + STRENGTH_CONFIG.recencyWindowDays
    const sets = await loadAnalyticsSets(undefined, now - backDays * DAY_MS, now)
    const map = await exerciseMapFor(sets)
    return computeMuscleScoreSeries(sets, map, muscleId, { now, bodyweightKg: settings.bodyweightKg, weeks })
  }, [settings.bodyweightKg, muscleId, weeks])
}

/** Reactive active-training-day est-1RM trend for one exercise over `weeks`. */
export function useExercise1RMSeries(
  exerciseId: string | undefined,
  weeks: number,
  refreshKey?: number,
): SeriesPoint[] | undefined {
  const settings = useSettings()
  return useAnalyticsQuery(async () => {
    if (!exerciseId) return []
    const now = Date.now()
    const backDays = weeks * 7 + STRENGTH_CONFIG.recencyWindowDays
    const sets = await loadAnalyticsSets(undefined, now - backDays * DAY_MS, now)
    const map = await exerciseMapFor(sets)
    return computeExercise1RMSeries(sets, map, exerciseId, { now, bodyweightKg: settings.bodyweightKg, weeks })
  }, refreshKey === undefined
    ? [settings.bodyweightKg, exerciseId, weeks]
    : [settings.bodyweightKg, exerciseId, weeks, refreshKey])
}

/** Reactive achievements (total workouts, streak, weekly goal, badges). */
export function useAchievements(): Achievements | undefined {
  const plan = usePlanConfig()
  return useAnalyticsQuery(async () => {
    const now = Date.now()
    const workouts = await db.workouts.where('status').equals('completed').toArray()
    return computeAchievements(workouts, { workoutsPerWeek: plan.workoutsPerWeek, now })
  }, [plan.workoutsPerWeek])
}
