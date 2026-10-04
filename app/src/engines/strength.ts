// Strength scoring — est-1RM, per-muscle strength scores, and an overall score.
// Per Strength-Scoring-Spec.md. Pure functions over logged working sets; tunables in
// STRENGTH_CONFIG. est-1RM uses its configured formula and low-rep guard; muscle scores normalize a
// lift's strength-to-bodyweight ratio against a per-muscle reference so the 14 groups
// land on a comparable 0..~99 band, then the overall score weights muscles by region.
import { getExercise } from '../db/content'
import { bodyweightWorkingLoadKg, isBodyweightExercise } from '../lib/bodyweightLoad'
import { localDayKey } from '../lib/date'
import { MUSCLE_GROUPS } from '../lib/muscleMap'
import { effectiveRepCredit } from '../lib/reps'
import type { ExerciseSet } from '../types'

export interface StrengthConfig {
  /** Formula used consistently for estimates, inversions, PRs, scores, and generator seeding. */
  estimator: StrengthEstimator
  /** Formula-specific input caps; Brzycki stays below its less reliable 10+ rep range. */
  repCapByEstimator: Record<StrengthEstimator, number>
  /** Only sets within this trailing window count toward the current score. */
  recencyWindowDays: number
  /** Half-life for fading older representative-lift strength into the muscle score. */
  recencyHalfLifeDays: number
  /** Default chart history window when a caller does not supply a selected timeframe. */
  defaultSeriesWindowWeeks: number
  /** Proxy load fraction of bodyweight for unloaded exercises. */
  bodyweightFraction: number
  /** A strength-to-bodyweight ratio at this anchor reads ~this score. */
  scoreAnchor: number
  scoreCap: number
  /** Defensive reference ratio used when a custom config omits a muscle entry. */
  fallbackRefRatio: number
  /** Defensive overall-score weight used when a custom config omits a muscle entry. */
  fallbackRegionWeight: number
  /** Per-muscle bw-ratio proxy that should read ~scoreAnchor; see Strength-Scoring-Spec.md §2.1. */
  refRatio: Record<number, number>
  /** Per-muscle overall-score influence heuristic; see Strength-Scoring-Spec.md §3.1. */
  regionWeight: Record<number, number>
}

export type StrengthEstimator = 'epley' | 'brzycki'

export const STRENGTH_CONFIG: StrengthConfig = {
  estimator: 'epley',
  repCapByEstimator: { epley: 12, brzycki: 9 },
  recencyWindowDays: 42,
  recencyHalfLifeDays: 28,
  defaultSeriesWindowWeeks: 16,
  bodyweightFraction: 0.65,
  scoreAnchor: 90,
  scoreCap: 99,
  fallbackRefRatio: 1,
  fallbackRegionWeight: 0.5,
  // Per-muscle proxies documented in Strength-Scoring-Spec.md §2.1. The chest
  // value is derived from that spec's worked example; all other ratios are
  // explicitly provisional and no public strength-standard source is claimed.
  refRatio: {
    1: 1.1, // Chest (bench)
    2: 0.65, // Shoulders (OHP)
    3: 0.55, // Triceps
    4: 1.1, // Upper Back (row/pulldown)
    5: 1.6, // Lower Back (deadlift)
    6: 1.1, // Traps (shrug)
    7: 0.45, // Biceps (curl)
    8: 0.45, // Forearms
    9: 1.6, // Quadriceps (squat)
    10: 1.1, // Hamstrings
    11: 1.6, // Glutes
    12: 1.6, // Calves
    13: 0.6, // Hips / Adductors
    14: 0.55, // Abdominals
  },
  regionWeight: {
    1: 1.0, 2: 0.8, 3: 0.5, 4: 1.0, 5: 0.8, 6: 0.5, 7: 0.5,
    8: 0.3, 9: 1.2, 10: 1.0, 11: 1.0, 12: 0.5, 13: 0.5, 14: 0.5,
  },
}

const DAY_MS = 86_400_000
export const EPLEY_REP_FACTOR = 30
const BRZYCKI_REP_FACTOR = 36
const BRZYCKI_REP_OFFSET = 37
const REP_MAX_PROJECTION_REPS = { three: 3, ten: 10 } as const

/** Recency contribution in [0,1], using the same transparent half-life idea as recovery. */
export function recencyWeight(ageDays: number, halfLifeDays: number): number {
  if (ageDays <= 0) return 1
  if (halfLifeDays <= 0) return 0
  return Math.exp((-Math.LN2 * ageDays) / halfLifeDays)
}

/** Configured estimated 1-rep-max (kg); the exact 1-rep guard precedes the formula. */
export function est1RM(
  weightKg: number,
  reps: number,
  cfg: Pick<StrengthConfig, 'estimator' | 'repCapByEstimator'> = STRENGTH_CONFIG,
): number {
  if (!Number.isFinite(weightKg) || weightKg <= 0 || !Number.isFinite(reps) || reps <= 0) return 0
  /*
   * The low-rep guard the doc comment (and `Strength-Scoring-Spec.md` §1) has always promised:
   * "For `reps = 1`, est_1rm = weight (correct)."
   *
   * Epley's w x (1 + r/30) returns 1.033w at r = 1, so a TRUE single was credited with 3.3% more
   * than the user actually lifted. Nothing downstream is stored, which is exactly why this mattered
   * everywhere at once: PR detection (`recentPRs`, `enhancedWorkoutReport`), the max-effort prompt,
   * the Body-tab exercise history, and the generator's weight seeding all derive from this
   * function. A 100 kg single registered as a 103.3 kg estimate - a PR the user never hit.
  */
  if (reps <= 1) return weightKg
  const repCap = cfg.repCapByEstimator[cfg.estimator]
  if (!Number.isFinite(repCap) || repCap <= 1) return 0
  const r = Math.min(reps, repCap)
  if (cfg.estimator === 'brzycki') {
    const denominator = BRZYCKI_REP_OFFSET - r
    return denominator > 0 ? weightKg * BRZYCKI_REP_FACTOR / denominator : 0
  }
  return weightKg * (1 + r / EPLEY_REP_FACTOR)
}

/** Invert the selected estimate for a target rep count when projecting or seeding a lift. */
export function workingWeightFromEst1RM(
  est1RMKg: number,
  reps: number,
  cfg: Pick<StrengthConfig, 'estimator'> = STRENGTH_CONFIG,
): number {
  if (!Number.isFinite(est1RMKg) || est1RMKg <= 0 || !Number.isFinite(reps) || reps <= 0) return 0
  // Keeps either selected formula exact at 1 rep and mirrors the forward low-rep guard. Without
  // this, the Epley inverse would prescribe 3.2% below an est-1RM for a single-rep target.
  if (reps <= 1) return est1RMKg
  if (cfg.estimator === 'brzycki') {
    const remaining = BRZYCKI_REP_OFFSET - reps
    return remaining > 0 ? est1RMKg * remaining / BRZYCKI_REP_FACTOR : 0
  }
  return est1RMKg / (1 + reps / EPLEY_REP_FACTOR)
}

/** est-1RM for a single working set, using a bodyweight proxy for unloaded lifts. */
export function setEst1RM(
  set: ExerciseSet,
  exerciseId: string,
  bodyweightKg: number,
  cfg: StrengthConfig,
): number {
  // Keep strength eligibility aligned with logged-set semantics: typed warm-ups and timed rows
  // are not working sets even if legacy reps/load values are also present.
  if (set.reps == null || effectiveRepCredit(set) <= 0) return 0
  const ex = getExercise(exerciseId)
  if (isBodyweightExercise(ex)) {
    return est1RM(
      bodyweightWorkingLoadKg(
        exerciseId,
        bodyweightKg,
        set.weightKg,
        set.multiplier || 1,
        cfg.bodyweightFraction,
        ex?.bodyweightLoadFraction,
      ),
      set.reps,
      cfg,
    )
  }
  if (set.weightKg != null && set.weightKg > 0) {
    return est1RM(set.weightKg * (set.multiplier || 1), set.reps, cfg)
  }
  return 0
}

export interface RepMaxEstimates {
  oneRmKg: number
  threeRmKg: number
  tenRmKg: number
}

/** Project 1RM, 3RM, and 10RM from the best valid working-set est-1RM. */
export function estimateRepMaxes(
  sets: ExerciseSet[],
  exerciseId: string,
  bodyweightKg: number,
  cfg: StrengthConfig = STRENGTH_CONFIG,
): RepMaxEstimates {
  let bestOneRmKg = 0
  for (const set of sets) {
    bestOneRmKg = Math.max(bestOneRmKg, setEst1RM(set, exerciseId, bodyweightKg, cfg))
  }
  return {
    oneRmKg: bestOneRmKg,
    threeRmKg: workingWeightFromEst1RM(bestOneRmKg, REP_MAX_PROJECTION_REPS.three, cfg),
    tenRmKg: workingWeightFromEst1RM(bestOneRmKg, REP_MAX_PROJECTION_REPS.ten, cfg),
  }
}

export interface MuscleScore {
  muscleGroupId: number
  score: number // 0 = no recent history
}

export interface StrengthScores {
  overall: number
  perMuscle: MuscleScore[]
  /** exerciseId -> current best est-1RM (kg) within the recency window. */
  perExercise: Map<string, number>
}

/** Compute current per-exercise est-1RM, per-muscle scores, and the overall score. */
export function computeStrength(
  sets: ExerciseSet[],
  exerciseIdByWe: Map<string, string>,
  opts: { now: number; bodyweightKg: number; config?: StrengthConfig },
): StrengthScores {
  const cfg = opts.config ?? STRENGTH_CONFIG
  const cut = opts.now - cfg.recencyWindowDays * DAY_MS
  const bw = opts.bodyweightKg

  // Best recent est-1RM per exercise, retaining the set date so muscle scores can
  // weight each representative lift by recency instead of treating the whole
  // trailing window as equally current.
  const perExercise = new Map<string, number>()
  const bestByExercise = new Map<string, { est1RM: number; loggedAt: number }>()
  for (const set of sets) {
    if (set.loggedAt < cut || set.loggedAt > opts.now) continue
    const exId = exerciseIdByWe.get(set.workoutExerciseId)
    if (!exId) continue
    const e1 = setEst1RM(set, exId, bw, cfg)
    if (e1 <= 0) continue
    const previous = bestByExercise.get(exId)
    if (!previous || e1 > previous.est1RM || (e1 === previous.est1RM && set.loggedAt > previous.loggedAt)) {
      bestByExercise.set(exId, { est1RM: e1, loggedAt: set.loggedAt })
      perExercise.set(exId, e1)
    }
  }

  // Per-muscle score = involvement- and recency-weighted strength-to-bodyweight
  // average across the user's representative lifts. Primary links contribute 1.0
  // and secondary links contribute 0.5 through the normalized content contract.
  const weightedIndex = new Map<number, { sum: number; weight: number }>()
  if (bw > 0) {
    for (const [exId, best] of bestByExercise) {
      const ex = getExercise(exId)
      if (!ex) continue
      const index = best.est1RM / bw
      const ageDays = Math.max(0, (opts.now - best.loggedAt) / DAY_MS)
      const recency = recencyWeight(ageDays, cfg.recencyHalfLifeDays)
      for (const m of ex.muscles) {
        const contribution = weightedIndex.get(m.muscleGroupId) ?? { sum: 0, weight: 0 }
        contribution.sum += index * m.weight * recency
        contribution.weight += m.weight * recency
        weightedIndex.set(m.muscleGroupId, contribution)
      }
    }
  }

  const perMuscle: MuscleScore[] = MUSCLE_GROUPS.map((g) => {
    const contribution = weightedIndex.get(g.id)
    if (!contribution || contribution.weight <= 0) return { muscleGroupId: g.id, score: 0 }
    const idx = contribution.sum / contribution.weight
    const ref = cfg.refRatio[g.id] ?? cfg.fallbackRefRatio
    const score = Math.min(cfg.scoreCap, Math.round((cfg.scoreAnchor * idx) / ref))
    return { muscleGroupId: g.id, score }
  })

  // Overall = region-weighted average over all canonical muscles. Untrained groups
  // keep their per-muscle score of 0 and still occupy their share of the denominator,
  // so a single-region history cannot read as a whole-body score.
  let wSum = 0
  let sSum = 0
  for (const ms of perMuscle) {
    const w = cfg.regionWeight[ms.muscleGroupId] ?? cfg.fallbackRegionWeight
    wSum += w
    sSum += ms.score * w
  }
  const overall = wSum > 0 ? Math.round(sSum / wSum) : 0

  return { overall, perMuscle, perExercise }
}

export interface StrengthPoint {
  date: number
  overall: number
}

/** First index i with times[i] >= target (times sorted ascending). */
function lowerBound(times: number[], target: number): number {
  let lo = 0
  let hi = times.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (times[mid] < target) lo = mid + 1
    else hi = mid
  }
  return lo
}

/** First index i with times[i] > target (times sorted ascending). */
function upperBound(times: number[], target: number): number {
  let lo = 0
  let hi = times.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (times[mid] <= target) lo = mid + 1
    else hi = mid
  }
  return lo
}

export interface SeriesPoint {
  date: number
  value: number
}

interface SeriesOpts {
  now: number
  bodyweightKg: number
  weeks?: number
  config?: StrengthConfig
}

function endOfLocalDay(timestamp: number): number {
  const date = new Date(timestamp)
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime() - 1
}

/**
 * Shared active-day as-of series. Each point represents one local calendar day on
 * which the user logged a set, and recomputes scores over only that day's trailing
 * window [asOf - recency, asOf]. The sets are sorted once and searched with binary
 * bounds, so historical points do not rescan the full input. The `weeks` option is
 * the chart window, not the number of output points; days without a positive value
 * for the requested scope are dropped.
 */
function seriesWith(
  sets: ExerciseSet[],
  exerciseIdByWe: Map<string, string>,
  opts: SeriesOpts,
  pick: (scores: StrengthScores) => number | null,
): SeriesPoint[] {
  const cfg = opts.config ?? STRENGTH_CONFIG
  const weeks = opts.weeks ?? cfg.defaultSeriesWindowWeeks
  const windowDays = Math.max(1, Math.round(weeks * 7))
  const recencyMs = cfg.recencyWindowDays * DAY_MS
  const sorted = [...sets].sort((a, b) => a.loggedAt - b.loggedAt)
  const times = sorted.map((s) => s.loggedAt)
  const windowStartDate = new Date(opts.now)
  windowStartDate.setHours(0, 0, 0, 0)
  windowStartDate.setDate(windowStartDate.getDate() - (windowDays - 1))
  const windowStart = windowStartDate.getTime()
  const activeDays = new Map<string, number>()
  for (const set of sorted) {
    if (set.loggedAt < windowStart || set.loggedAt > opts.now) continue
    const day = localDayKey(set.loggedAt)
    activeDays.set(day, Math.min(opts.now, endOfLocalDay(set.loggedAt)))
  }

  const out: SeriesPoint[] = []
  for (const asOf of [...activeDays.values()].sort((a, b) => a - b)) {
    const lo = lowerBound(times, asOf - recencyMs)
    const hi = upperBound(times, asOf)
    if (hi <= lo) continue
    const scores = computeStrength(sorted.slice(lo, hi), exerciseIdByWe, {
      now: asOf,
      bodyweightKg: opts.bodyweightKg,
      config: cfg,
    })
    const value = pick(scores)
    if (value != null && value > 0) out.push({ date: asOf, value })
  }
  return out
}

/** Active-training-day time-series of the overall strength score. */
export function computeStrengthSeries(
  sets: ExerciseSet[],
  exerciseIdByWe: Map<string, string>,
  opts: SeriesOpts,
): StrengthPoint[] {
  return seriesWith(sets, exerciseIdByWe, opts, (s) => s.overall).map((p) => ({
    date: p.date,
    overall: p.value,
  }))
}

/** Active-training-day time-series of one muscle group's score. */
export function computeMuscleScoreSeries(
  sets: ExerciseSet[],
  exerciseIdByWe: Map<string, string>,
  muscleId: number,
  opts: SeriesOpts,
): SeriesPoint[] {
  return seriesWith(
    sets,
    exerciseIdByWe,
    opts,
    (s) => s.perMuscle.find((m) => m.muscleGroupId === muscleId)?.score ?? null,
  )
}

/** Active-training-day time-series of one exercise's best est-1RM (kg). */
export function computeExercise1RMSeries(
  sets: ExerciseSet[],
  exerciseIdByWe: Map<string, string>,
  exerciseId: string,
  opts: SeriesOpts,
): SeriesPoint[] {
  return seriesWith(sets, exerciseIdByWe, opts, (s) => s.perExercise.get(exerciseId) ?? null)
}

/**
 * Mark which of an exercise's chronologically-ordered working sets set a new est-1RM
 * personal record (running max). Returns a Set of set ids that were PRs.
 */
export function findPRSetIds(
  sets: ExerciseSet[],
  exerciseId: string,
  bodyweightKg: number,
  cfg: StrengthConfig = STRENGTH_CONFIG,
): Set<string> {
  /*
   * Order totally, not just by `loggedAt`.
   *
   * `Array.prototype.sort` is stable, so sorting on `loggedAt` alone leaves sets that share a
   * millisecond in whatever order the caller happened to pass them - and this loop credits a PR to
   * whichever of them it sees first. Measured with a 90kg and a 100kg set at the same instant:
   * lighter-first marked BOTH as PRs, heavier-first marked only the heavier. Same data, different
   * answer, because the lighter set beat a running best of 0 before the heavier one raised it.
   *
   * Identical timestamps are reachable in normal use: CSV import, the sample export and
   * `createPastWorkout` all write several sets at one `loggedAt`, and fast logging can too.
   *
   * The tie-break runs in order of how much real information each key carries:
   *   1. `setIndex` - the actual within-session order. A lighter set logged earlier keeps its PR,
   *      exactly as it would if the timestamps differed. That is a real PR, not an artefact.
   *   2. est-1RM descending - when even `setIndex` ties there is no ordering information left, so
   *      the strongest set is credited and a weaker set at the same instant is NOT given a badge it
   *      cannot have earned.
   *   3. id - a final stabiliser so the result is a pure function of the data.
   */
  const scored = sets
    .filter((s) => !s.isWarmup)
    .map((s) => ({ set: s, e1: setEst1RM(s, exerciseId, bodyweightKg, cfg) }))
    .sort(
      (a, b) =>
        a.set.loggedAt - b.set.loggedAt ||
        a.set.setIndex - b.set.setIndex ||
        b.e1 - a.e1 ||
        (a.set.id < b.set.id ? -1 : a.set.id > b.set.id ? 1 : 0),
    )
  const prs = new Set<string>()
  let best = 0
  for (const { set, e1 } of scored) {
    if (e1 > 0 && e1 > best) {
      best = e1
      prs.add(set.id)
    }
  }
  return prs
}
