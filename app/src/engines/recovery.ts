// Recovery model — an original, transparent muscle-recovery engine.
// Per Recovery-Model-Spec.md. Each working set deposits fatigue into the muscles it
// works (effective_load x involvement), decaying exponentially per a per-muscle
// half-life. Fatigue is normalized against a personalized capacity -> recovered_pct
// (0..100) per muscle group. Pure functions over logged sets; all magic numbers live
// in RECOVERY_CONFIG so the model can be tuned without touching logic.
import { getExercise } from '../db/content'
import { bodyweightWorkingLoadKg, isBodyweightExercise } from '../lib/bodyweightLoad'
import { MUSCLE_GROUPS } from '../lib/muscleMap'
import { effectiveRepCredit } from '../lib/reps'
import {
  effectiveSegmentRepCredit,
  segmentsForSet,
  type SetSegmentsBySet,
} from '../lib/volume'
import type { ExerciseSet, Experience, MuscleRecoveryState, SetSegment } from '../types'

const HOUR_MS = 3_600_000
const DAY_MS = 86_400_000

export interface RecoveryConfig {
  /** Sets older than this don't meaningfully contribute fatigue (already decayed). */
  lookbackDays: number
  /** Window used to personalize each muscle's capacity from training history. */
  capacityWindowDays: number
  /** Inclusive recovered-percent cutoff for the Body tab's fresh-muscle count (presentation only). */
  freshThresholdPct: number
  /**
   * Minimum share of a muscle's best trailing session load for a session to count as evidence of
   * that muscle's working capacity. Below it the muscle was only incidental to that session, not
   * trained by it. Without this floor, logging a LITTLE extra work makes a muscle read as MORE
   * fatigued, because capacity is the denominator of fatigue_ratio.
   */
  capacitySessionFloorFraction: number
  /** Capacity multiplier k: a single hard session should fatigue a muscle most of
   *  the way, but not necessarily max it. */
  capacityK: number
  /** Proxy load fraction of bodyweight for unloaded exercises (e.g. push-up ~0.65). */
  defaultBodyweightFraction: number
  /** Defensive half-life when an injected config lacks a canonical muscle entry. */
  fallbackHalfLifeHours: number
  /** Defensive load-unit capacity when an injected config lacks a canonical muscle entry. */
  fallbackBaseCapacity: number
  /** Defensive multiplier when an injected config lacks the user's experience entry. */
  fallbackExperienceMultiplier: number
  /** Hours for a muscle's fatigue to halve (larger/compound movers recover slower). */
  halfLifeHours: Record<number, number>
  /** Fallback capacity per muscle (intermediate baseline) when history is thin. */
  baseCapacity: Record<number, number>
  /** Scales the fallback capacity by training experience. */
  experienceMult: Record<Experience, number>
}

// Muscle ids are the 14 canonical groups from muscleMap.ts.
export const RECOVERY_CONFIG: RecoveryConfig = {
  lookbackDays: 10,
  capacityWindowDays: 42,
  freshThresholdPct: 90,
  capacityK: 1.5,
  capacitySessionFloorFraction: 0.3,
  defaultBodyweightFraction: 0.65,
  fallbackHalfLifeHours: 36,
  fallbackBaseCapacity: 1500,
  fallbackExperienceMultiplier: 1,
  // half-lives (hours), Recovery-Model-Spec.md §5
  halfLifeHours: {
    1: 40, // Chest
    2: 36, // Shoulders
    3: 30, // Triceps
    4: 40, // Upper Back
    5: 60, // Lower Back
    6: 36, // Traps
    7: 30, // Biceps
    8: 24, // Forearms
    9: 48, // Quadriceps
    10: 48, // Hamstrings
    11: 48, // Glutes
    12: 24, // Calves
    13: 36, // Hips / Adductors
    14: 24, // Abdominals
  },
  // default (intermediate) capacities in load-units (reps x kg per fatiguing session)
  baseCapacity: {
    1: 2000,
    2: 1400,
    3: 1200,
    4: 2000,
    5: 1800,
    6: 1400,
    7: 1000,
    8: 800,
    9: 2600,
    10: 2000,
    11: 2200,
    12: 1400,
    13: 1200,
    14: 1000,
  },
  experienceMult: { beginner: 0.6, intermediate: 1.0, advanced: 1.6 },
}

/** Exponential recovery factor in [0,1]: 1 at dt=0, 0.5 at dt=half_life, etc. */
export function decay(deltaHours: number, halfLifeHours: number): number {
  if (deltaHours <= 0) return 1
  if (halfLifeHours <= 0) return 0
  return Math.exp((-Math.LN2 * deltaHours) / halfLifeHours)
}

/**
 * Effective load (kg-reps) of one working set. Partial reps add conservative load credit.
 * Bodyweight / unloaded exercises use a
 * proxy load (fraction x bodyweight x effective reps) so push-ups/pull-ups still create fatigue.
 * Cardio/timed sets (no reps) and machine-only loads return 0.
 */
export function effectiveSetLoad(
  set: ExerciseSet,
  exerciseId: string,
  bodyweightKg: number,
  fraction: number,
): number {
  const reps = effectiveRepCredit(set)
  if (reps <= 0) return 0
  const mult = set.multiplier || 1
  const ex = getExercise(exerciseId)
  if (isBodyweightExercise(ex)) {
    return reps * bodyweightWorkingLoadKg(
      exerciseId,
      bodyweightKg,
      set.weightKg,
      mult,
      fraction,
      ex?.bodyweightLoadFraction,
    )
  }
  if (set.weightKg != null && set.weightKg > 0) {
    return reps * set.weightKg * mult
  }
  return 0
}

/** Effective load for one grouped child bout, inheriting exercise and multiplier from its parent. */
export function effectiveSegmentLoad(
  segment: SetSegment,
  parent: ExerciseSet,
  exerciseId: string,
  bodyweightKg: number,
  fraction: number,
): number {
  const reps = effectiveSegmentRepCredit(segment)
  if (reps <= 0) return 0
  const mult = parent.multiplier || 1
  const ex = getExercise(exerciseId)
  if (isBodyweightExercise(ex)) {
    return reps * bodyweightWorkingLoadKg(
      exerciseId,
      bodyweightKg,
      segment.weightKg,
      mult,
      fraction,
      ex?.bodyweightLoadFraction,
    )
  }
  if (segment.weightKg != null && Number.isFinite(segment.weightKg) && segment.weightKg > 0) {
    return reps * segment.weightKg * mult
  }
  return 0
}

function capacityFor(
  muscleId: number,
  sessionLoads: Map<string, number> | undefined,
  experience: Experience,
  cfg: RecoveryConfig,
): number {
  // Personalized: k x trailing average per-session load, once there's enough history.
  //
  // Only sessions that actually TRAINED this muscle may define its capacity. A session where the
  // muscle was incidental (chest catching a 0.5 secondary from one light overhead press) is not
  // evidence of chest's working capacity. Capacity is the DENOMINATOR of fatigue_ratio, so
  // averaging such sessions in shrinks it far more than they add fatigue to the numerator — and
  // recovered_pct then FALLS when the user does more work. Measured before this floor existed:
  // one 160-load-unit accessory set moved chest from 52% to 29% recovered by dragging capacity
  // 2880 -> 2000, and because the generator skips any muscle under its 35% threshold, that turned
  // a push day into a triceps-only session. See Recovery-Model-Spec.md §4.
  if (sessionLoads && sessionLoads.size >= 2) {
    const loads = [...sessionLoads.values()]
    const peak = Math.max(...loads)
    const floor = peak * cfg.capacitySessionFloorFraction
    const qualifying = loads.filter((load) => load >= floor)
    if (qualifying.length >= 2) {
      const sum = qualifying.reduce((acc, load) => acc + load, 0)
      return cfg.capacityK * (sum / qualifying.length)
    }
  }
  // Fallback: experience-scaled default until history accrues.
  const base = cfg.baseCapacity[muscleId] ?? cfg.fallbackBaseCapacity
  return base * (cfg.experienceMult[experience] ?? cfg.fallbackExperienceMultiplier)
}

export interface RecoveryOpts {
  now: number
  bodyweightKg: number
  experience: Experience
  /** Owning Workout.id by WorkoutExercise id; required to measure capacity per real session. */
  workoutIdByWe: ReadonlyMap<string, string>
  /** Optional normalized drop/myo child bouts keyed by parent ExerciseSet id. */
  segmentsBySet?: SetSegmentsBySet
  config?: RecoveryConfig
}

/**
 * Compute recovered_pct for all 14 muscle groups from recent logged sets.
 * `exerciseIdByWe` maps each set's workoutExerciseId -> exerciseId (so we can read
 * muscle involvement from the static content); `opts.workoutIdByWe` maps the same slot to its
 * owning session for capacity history. Untrained muscles read 100% (fresh).
 */
export function computeRecovery(
  sets: readonly ExerciseSet[],
  exerciseIdByWe: Map<string, string>,
  opts: RecoveryOpts,
): MuscleRecoveryState[] {
  const cfg = opts.config ?? RECOVERY_CONFIG
  const { now, bodyweightKg, experience, workoutIdByWe, segmentsBySet } = opts
  const lookbackCut = now - cfg.lookbackDays * DAY_MS
  const capacityCut = now - cfg.capacityWindowDays * DAY_MS

  const fatigue = new Map<number, number>() // muscle -> decayed fatigue (lookback)
  const lastTrained = new Map<number, number>() // muscle -> latest set time
  const sessionLoad = new Map<number, Map<string, number>>() // muscle -> owning Workout.id -> load

  for (const set of sets) {
    if (set.isWarmup) continue
    const exId = exerciseIdByWe.get(set.workoutExerciseId)
    if (!exId) continue
    const ex = getExercise(exId)
    if (!ex || ex.muscles.length === 0) continue
    const workoutId = workoutIdByWe.get(set.workoutExerciseId)

    const bouts = [
      {
        loggedAt: set.loggedAt,
        load: effectiveSetLoad(set, exId, bodyweightKg, cfg.defaultBodyweightFraction),
      },
      ...segmentsForSet(set, segmentsBySet?.get(set.id) ?? []).map((segment) => ({
        loggedAt: segment.loggedAt,
        load: effectiveSegmentLoad(
          segment,
          set,
          exId,
          bodyweightKg,
          cfg.defaultBodyweightFraction,
        ),
      })),
    ]

    for (const bout of bouts) {
      if (
        !Number.isFinite(bout.loggedAt) ||
        bout.loggedAt < capacityCut ||
        bout.loggedAt > now ||
        bout.load <= 0
      ) continue

      const inLookback = bout.loggedAt >= lookbackCut
      const dtHours = (now - bout.loggedAt) / HOUR_MS

      for (const m of ex.muscles) {
        const contribution = bout.load * m.weight

        // Capacity history (full window) is keyed by the owning workout, not a calendar day.
        // If the owning WorkoutExercise link is missing, preserve fatigue from the logged set but
        // do not let an ungrouped bout distort a session-level capacity estimate.
        if (workoutId) {
          let perSession = sessionLoad.get(m.muscleGroupId)
          if (!perSession) {
            perSession = new Map()
            sessionLoad.set(m.muscleGroupId, perSession)
          }
          perSession.set(workoutId, (perSession.get(workoutId) ?? 0) + contribution)
        }

        // Fatigue (lookback window only).
        if (inLookback) {
          const hl = cfg.halfLifeHours[m.muscleGroupId] ?? cfg.fallbackHalfLifeHours
          fatigue.set(
            m.muscleGroupId,
            (fatigue.get(m.muscleGroupId) ?? 0) + contribution * decay(dtHours, hl),
          )
          const prev = lastTrained.get(m.muscleGroupId)
          if (prev == null || bout.loggedAt > prev) {
            lastTrained.set(m.muscleGroupId, bout.loggedAt)
          }
        }
      }
    }
  }

  return MUSCLE_GROUPS.map((g) => {
    const f = fatigue.get(g.id) ?? 0
    const capacity = capacityFor(g.id, sessionLoad.get(g.id), experience, cfg)
    const ratio = capacity > 0 ? Math.min(1, f / capacity) : 0
    return {
      muscleGroupId: g.id,
      fatigue: ratio,
      recoveredPct: Math.round(100 * (1 - ratio)),
      lastTrainedAt: lastTrained.get(g.id) ?? null,
    }
  })
}
