// Weekly set targets — per-muscle volume goals with primary=1 / secondary=0.5
// weighting (the same rule the recovery and dataset docs use). Drives the Targets tab
// and feeds the generator's emphasis (muscles behind for the week get boosted).
import { getExercise } from '../db/content'
import { MUSCLE_GROUPS } from '../lib/muscleMap'
import { effectiveRepCredit } from '../lib/reps'
import type { ExerciseSet, Goal, Region } from '../types'

const DAYS_PER_WEEK = 7
const REGION_ORDER: Region[] = ['push', 'pull', 'legs', 'core']

export interface TargetsConfig {
  /** Base weekly working-set target per muscle id (intermediate baseline). */
  baseWeeklySets: Record<number, number>
  /** Scales targets by training goal. */
  goalMultiplier: Record<Goal, number>
  /** Fallback values for partial/custom target maps. */
  fallbackBaseWeeklySets: number
  fallbackGoalMultiplier: number
  /** Deficit multiplier = floor + range * fraction of target still unmet. */
  deficitMultiplierFloor: number
  deficitMultiplierRange: number
}

export const TARGETS_CONFIG: TargetsConfig = {
  baseWeeklySets: {
    1: 14, 2: 12, 3: 10, 4: 14, 5: 8, 6: 8, 7: 10,
    8: 6, 9: 14, 10: 12, 11: 12, 12: 10, 13: 8, 14: 10,
  },
  goalMultiplier: { build_muscle: 1.2, strength: 0.8, endurance: 1.3, general: 1.0 },
  fallbackBaseWeeklySets: 10,
  fallbackGoalMultiplier: 1,
  deficitMultiplierFloor: 0.5,
  deficitMultiplierRange: 1,
}

export interface MuscleTargetProgress {
  muscleGroupId: number
  target: number
  completed: number
}

export interface TargetSummary {
  target: number
  completed: number
  cappedCompleted: number
  overallPct: number
  goalsHit: number
  muscleCount: number
}

export interface RegionTargetProgress extends TargetSummary {
  region: Region
}

export interface WeeklyTargetSummary extends TargetSummary {
  weekStart: number
  weekEnd: number
}

/** Local week bounds [Mon 00:00, next Mon 00:00) containing `now`. */
export function weekBounds(now: number): { start: number; end: number } {
  const start = new Date(now)
  start.setHours(0, 0, 0, 0)
  const dayFromMon = (start.getDay() + 6) % 7 // Mon=0 .. Sun=6
  start.setDate(start.getDate() - dayFromMon)

  const end = new Date(start)
  end.setDate(end.getDate() + DAYS_PER_WEEK)
  return { start: start.getTime(), end: end.getTime() }
}

export function summarizeTargets(muscles: MuscleTargetProgress[]): TargetSummary {
  const target = muscles.reduce((s, m) => s + m.target, 0)
  const completed = muscles.reduce((s, m) => s + m.completed, 0)
  const cappedCompleted = muscles.reduce((s, m) => s + Math.min(m.completed, m.target), 0)
  const goalsHit = muscles.filter((m) => m.target > 0 && m.completed >= m.target).length
  return {
    target,
    completed: Math.round(completed * 2) / 2,
    cappedCompleted: Math.round(cappedCompleted * 2) / 2,
    overallPct: target > 0 ? Math.round((cappedCompleted / target) * 100) : 0,
    goalsHit,
    muscleCount: muscles.length,
  }
}

export function summarizeTargetsByRegion(muscles: MuscleTargetProgress[]): RegionTargetProgress[] {
  return REGION_ORDER.map((region) => {
    const ids = new Set(MUSCLE_GROUPS.filter((g) => g.region === region).map((g) => g.id))
    return { region, ...summarizeTargets(muscles.filter((m) => ids.has(m.muscleGroupId))) }
  })
}

/** Per-muscle weekly target counts for a goal. */
export function targetsFor(goal: Goal, cfg: TargetsConfig = TARGETS_CONFIG): Map<number, number> {
  const mult = cfg.goalMultiplier[goal] ?? cfg.fallbackGoalMultiplier
  const out = new Map<number, number>()
  for (const g of MUSCLE_GROUPS) {
    out.set(g.id, Math.round((cfg.baseWeeklySets[g.id] ?? cfg.fallbackBaseWeeklySets) * mult))
  }
  return out
}

/**
 * Hard upper bound for a muscle's weekly target credit when every scheduled session
 * reaches the generator's per-session cap. This is a reachability check, not a
 * recommendation to concentrate all of a muscle's work into one session.
 */
export function maxWeeklySetsForFrequency(sessionsPerWeek: number, maxSetsPerSession: number): number {
  const sessions = Number.isFinite(sessionsPerWeek) ? Math.max(0, Math.floor(sessionsPerWeek)) : 0
  const sessionCap = Number.isFinite(maxSetsPerSession) ? Math.max(0, maxSetsPerSession) : 0
  return sessions * sessionCap
}

/** Per-muscle completed (weighted) vs target sets for the given week. */
export function computeWeeklyTargets(
  sets: ExerciseSet[],
  exerciseIdByWe: Map<string, string>,
  opts: { weekStart: number; weekEnd: number; goal: Goal; config?: TargetsConfig },
): { muscles: MuscleTargetProgress[]; overallPct: number } {
  const cfg = opts.config ?? TARGETS_CONFIG
  const target = targetsFor(opts.goal, cfg)
  const completed = new Map<number, number>()
  for (const s of sets) {
    if (effectiveRepCredit(s) <= 0) continue
    if (s.loggedAt < opts.weekStart || s.loggedAt >= opts.weekEnd) continue
    const exId = exerciseIdByWe.get(s.workoutExerciseId)
    if (!exId) continue
    const ex = getExercise(exId)
    if (!ex) continue
    for (const m of ex.muscles) {
      completed.set(m.muscleGroupId, (completed.get(m.muscleGroupId) ?? 0) + m.weight)
    }
  }
  const muscles = MUSCLE_GROUPS.map((g) => ({
    muscleGroupId: g.id,
    target: target.get(g.id) ?? 0,
    completed: Math.round((completed.get(g.id) ?? 0) * 2) / 2, // nearest 0.5
  }))
  return { muscles, overallPct: summarizeTargets(muscles).overallPct }
}

/** Recent weekly target summaries, newest first, for the Targets history strip. */
export function computeWeeklyTargetHistory(
  sets: ExerciseSet[],
  exerciseIdByWe: Map<string, string>,
  opts: { latestWeekStart: number; weeks: number; goal: Goal; config?: TargetsConfig },
): WeeklyTargetSummary[] {
  const weeks = Math.max(1, Math.floor(opts.weeks))
  const out: WeeklyTargetSummary[] = []
  const latestWeek = new Date(opts.latestWeekStart)
  for (let i = 0; i < weeks; i++) {
    const weekStartDate = new Date(latestWeek)
    weekStartDate.setDate(weekStartDate.getDate() - i * DAYS_PER_WEEK)
    const weekEndDate = new Date(weekStartDate)
    weekEndDate.setDate(weekEndDate.getDate() + DAYS_PER_WEEK)
    const weekStart = weekStartDate.getTime()
    const weekEnd = weekEndDate.getTime()
    const { muscles } = computeWeeklyTargets(sets, exerciseIdByWe, {
      weekStart,
      weekEnd,
      goal: opts.goal,
      config: opts.config,
    })
    out.push({ weekStart, weekEnd, ...summarizeTargets(muscles) })
  }
  return out
}

/**
 * Per-muscle deficit multiplier for the generator: a muscle fully behind for the week
 * reads ~1.5 (boost), one fully met reads 0.5 (damp). Multiplied into Stage-1 emphasis.
 */
export function targetDeficitMultipliers(
  muscles: MuscleTargetProgress[],
  cfg: TargetsConfig = TARGETS_CONFIG,
): Map<number, number> {
  const out = new Map<number, number>()
  for (const t of muscles) {
    const remainingFrac = t.target > 0 ? Math.max(0, (t.target - t.completed) / t.target) : 0
    out.set(t.muscleGroupId, cfg.deficitMultiplierFloor + cfg.deficitMultiplierRange * remainingFrac)
  }
  return out
}
