// Weekly set targets — per-muscle volume goals with primary=1 / secondary=0.5
// weighting (the same rule the recovery and dataset docs use). Drives the Targets tab
// and feeds the generator's emphasis (muscles behind for the week get boosted).
import { getExercise } from '../db/content'
import { MUSCLE_GROUPS } from '../lib/muscleMap'
import type { ExerciseSet, Goal } from '../types'

const DAY_MS = 86_400_000

export interface TargetsConfig {
  /** Base weekly working-set target per muscle id (intermediate baseline). */
  baseWeeklySets: Record<number, number>
  /** Scales targets by training goal. */
  goalMultiplier: Record<Goal, number>
}

export const TARGETS_CONFIG: TargetsConfig = {
  baseWeeklySets: {
    1: 14, 2: 12, 3: 10, 4: 14, 5: 8, 6: 8, 7: 10,
    8: 6, 9: 14, 10: 12, 11: 12, 12: 10, 13: 8, 14: 10,
  },
  goalMultiplier: { build_muscle: 1.2, strength: 0.8, endurance: 1.3, general: 1.0 },
}

export interface MuscleTargetProgress {
  muscleGroupId: number
  target: number
  completed: number
}

/** Local week bounds [Mon 00:00, next Mon 00:00) containing `now`. */
export function weekBounds(now: number): { start: number; end: number } {
  const d = new Date(now)
  d.setHours(0, 0, 0, 0)
  const dayFromMon = (d.getDay() + 6) % 7 // Mon=0 .. Sun=6
  const start = d.getTime() - dayFromMon * DAY_MS
  return { start, end: start + 7 * DAY_MS }
}

/** Per-muscle weekly target counts for a goal. */
export function targetsFor(goal: Goal, cfg: TargetsConfig = TARGETS_CONFIG): Map<number, number> {
  const mult = cfg.goalMultiplier[goal] ?? 1
  const out = new Map<number, number>()
  for (const g of MUSCLE_GROUPS) out.set(g.id, Math.round((cfg.baseWeeklySets[g.id] ?? 10) * mult))
  return out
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
    if (s.isWarmup || s.reps == null) continue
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
  const totalTarget = muscles.reduce((s, m) => s + m.target, 0)
  const totalDone = muscles.reduce((s, m) => s + Math.min(m.completed, m.target), 0)
  const overallPct = totalTarget > 0 ? Math.round((totalDone / totalTarget) * 100) : 0
  return { muscles, overallPct }
}

/**
 * Per-muscle deficit multiplier for the generator: a muscle fully behind for the week
 * reads ~1.5 (boost), one fully met reads 0.5 (damp). Multiplied into Stage-1 emphasis.
 */
export function targetDeficitMultipliers(muscles: MuscleTargetProgress[]): Map<number, number> {
  const out = new Map<number, number>()
  for (const t of muscles) {
    const remainingFrac = t.target > 0 ? Math.max(0, (t.target - t.completed) / t.target) : 0
    out.set(t.muscleGroupId, 0.5 + remainingFrac) // [0.5, 1.5]
  }
  return out
}
