import { setEst1RM, STRENGTH_CONFIG } from './strength'
import type { Exercise, ExerciseSet, MuscleRecoveryState } from '../types'

export const MAX_EFFORT_DAY_MS = 86_400_000

const STRENGTH_CATEGORIES = new Set([
  'strength',
  'powerlifting',
  'olympic weightlifting',
  'strongman',
])

export interface MaxEffortConfig {
  lookbackDays: number
  recentPerformanceWindowDays: number
  minimumSessions: number
  minimumWorkingSets: number
  minimumRecoveryPct: number
  minimumCurrentPerformanceRatio: number
  prCooldownDays: number
  suggestedRepMin: number
  suggestedRepMax: number
}

export const MAX_EFFORT_CONFIG: MaxEffortConfig = {
  lookbackDays: 42,
  recentPerformanceWindowDays: 14,
  minimumSessions: 3,
  minimumWorkingSets: 4,
  minimumRecoveryPct: 90,
  minimumCurrentPerformanceRatio: 0.95,
  prCooldownDays: 7,
  suggestedRepMin: 3,
  suggestedRepMax: 5,
}

export interface MaxEffortAttempt {
  sessionId: string
  sets: readonly ExerciseSet[]
}

export interface MaxEffortExerciseHistory {
  exercise: Exercise
  attempts: readonly MaxEffortAttempt[]
}

export interface MaxEffortPrompt {
  exerciseId: string
  exerciseName: string
  currentEst1RMKg: number
  recoveryPct: number
  performanceRatio: number
  sessionCount: number
  workingSetCount: number
  lastTrainedAt: number
  suggestedRepMin: number
  suggestedRepMax: number
  reasons: string[]
}

export interface MaxEffortPromptOptions {
  now: number
  bodyweightKg: number
  config?: MaxEffortConfig
}

type Candidate = MaxEffortPrompt

function validSets(
  history: MaxEffortExerciseHistory,
  now: number,
  cfg: MaxEffortConfig,
  bodyweightKg: number,
): ExerciseSet[] {
  const cutoff = now - cfg.lookbackDays * MAX_EFFORT_DAY_MS
  return history.attempts
    .flatMap((attempt) => attempt.sets)
    .filter((set) => {
      if (set.isWarmup || set.loggedAt < cutoff || set.loggedAt > now) return false
      return setEst1RM(set, history.exercise.id, bodyweightKg, STRENGTH_CONFIG) > 0
    })
}

function primaryMuscleIds(exercise: Exercise): number[] {
  return [...new Set(
    exercise.muscles
      .filter((muscle) => muscle.role === 'primary')
      .map((muscle) => muscle.muscleGroupId),
  )]
}

function recoveryPctFor(
  exercise: Exercise,
  recovery: readonly MuscleRecoveryState[],
): number {
  const primaryIds = primaryMuscleIds(exercise)
  if (primaryIds.length === 0) return 0
  return Math.min(
    ...primaryIds.map(
      (id) => recovery.find((state) => state.muscleGroupId === id)?.recoveredPct ?? 0,
    ),
  )
}

function sessionSets(
  history: MaxEffortExerciseHistory,
  valid: readonly ExerciseSet[],
): { sessionId: string; sets: ExerciseSet[] }[] {
  const validIds = new Set(valid.map((set) => set.id))
  const sessions = new Map<string, ExerciseSet[]>()
  for (const attempt of history.attempts) {
    const sets = attempt.sets.filter((set) => validIds.has(set.id))
    if (sets.length === 0) continue
    const existing = sessions.get(attempt.sessionId) ?? []
    existing.push(...sets)
    sessions.set(attempt.sessionId, existing)
  }
  return [...sessions.entries()].map(([sessionId, sets]) => ({ sessionId, sets }))
}

function bestEst1RM(
  sets: readonly ExerciseSet[],
  exerciseId: string,
  bodyweightKg: number,
): number {
  return sets.reduce(
    (best, set) => Math.max(best, setEst1RM(set, exerciseId, bodyweightKg, STRENGTH_CONFIG)),
    0,
  )
}

function lastPRAt(
  sets: readonly ExerciseSet[],
  exerciseId: string,
  bodyweightKg: number,
): number | null {
  let best = 0
  let latest: number | null = null
  for (const set of [...sets].sort((a, b) => a.loggedAt - b.loggedAt)) {
    const estimate = setEst1RM(set, exerciseId, bodyweightKg, STRENGTH_CONFIG)
    if (estimate > best) {
      best = estimate
      latest = set.loggedAt
    }
  }
  return latest
}

function buildCandidate(
  history: MaxEffortExerciseHistory,
  recovery: readonly MuscleRecoveryState[],
  options: MaxEffortPromptOptions,
): Candidate | null {
  const cfg = options.config ?? MAX_EFFORT_CONFIG
  if (!STRENGTH_CATEGORIES.has(history.exercise.category)) return null
  if (primaryMuscleIds(history.exercise).length === 0) return null

  const sets = validSets(history, options.now, cfg, options.bodyweightKg)
  if (sets.length < cfg.minimumWorkingSets) return null
  const sessions = sessionSets(history, sets)
  if (sessions.length < cfg.minimumSessions) return null

  const latestAttempt = history.attempts
    .map((attempt) => ({
      attempt,
      lastLoggedAt: Math.max(...attempt.sets.map((set) => set.loggedAt)),
    }))
    .filter(({ lastLoggedAt }) => {
      const cutoff = options.now - cfg.lookbackDays * MAX_EFFORT_DAY_MS
      return lastLoggedAt >= cutoff && lastLoggedAt <= options.now
    })
    .sort((a, b) => b.lastLoggedAt - a.lastLoggedAt)[0]
  const latestFailure = latestAttempt?.attempt.sets.some((set) => set.hitFailure) ?? false

  const latestSession = sessions
    .map((session) => ({
      ...session,
      lastLoggedAt: Math.max(...session.sets.map((set) => set.loggedAt)),
    }))
    .sort((a, b) => b.lastLoggedAt - a.lastLoggedAt)[0]
  if (!latestSession) return null

  const recentCutoff = options.now - cfg.recentPerformanceWindowDays * MAX_EFFORT_DAY_MS
  const recentSets = sets.filter((set) => set.loggedAt >= recentCutoff)
  const lookbackBest = bestEst1RM(sets, history.exercise.id, options.bodyweightKg)
  const recentBest = bestEst1RM(recentSets, history.exercise.id, options.bodyweightKg)
  if (lookbackBest <= 0 || recentBest <= 0) return null

  const performanceRatio = recentBest / lookbackBest
  const recoveryPct = recoveryPctFor(history.exercise, recovery)
  const lastPR = lastPRAt(sets, history.exercise.id, options.bodyweightKg)
  const recentPR = lastPR != null && options.now - lastPR < cfg.prCooldownDays * MAX_EFFORT_DAY_MS
  const ready =
    recoveryPct >= cfg.minimumRecoveryPct &&
    performanceRatio >= cfg.minimumCurrentPerformanceRatio &&
    !recentPR &&
    !latestFailure
  if (!ready) return null

  return {
    exerciseId: history.exercise.id,
    exerciseName: history.exercise.name,
    currentEst1RMKg: recentBest,
    recoveryPct,
    performanceRatio,
    sessionCount: sessions.length,
    workingSetCount: sets.length,
    lastTrainedAt: latestSession.lastLoggedAt,
    suggestedRepMin: cfg.suggestedRepMin,
    suggestedRepMax: cfg.suggestedRepMax,
    reasons: [
      `${Math.round(recoveryPct)}% recovered across the primary muscles.`,
      `${sessions.length} consistent sessions in the last ${cfg.lookbackDays} days.`,
      `Recent estimated strength is ${Math.round(performanceRatio * 100)}% of your best.`,
    ],
  }
}

/** Return the single strongest deterministic candidate for a controlled top-set prompt. */
export function findMaxEffortPrompt(
  histories: readonly MaxEffortExerciseHistory[],
  recovery: readonly MuscleRecoveryState[],
  options: MaxEffortPromptOptions,
): MaxEffortPrompt | null {
  const candidates = histories
    .map((history) => buildCandidate(history, recovery, options))
    .filter((candidate): candidate is Candidate => candidate != null)
    .sort((a, b) =>
      b.recoveryPct - a.recoveryPct ||
      b.performanceRatio - a.performanceRatio ||
      b.sessionCount - a.sessionCount ||
      b.lastTrainedAt - a.lastTrainedAt ||
      a.exerciseId.localeCompare(b.exerciseId),
    )
  const selected = candidates[0]
  if (!selected) return null
  return selected
}
