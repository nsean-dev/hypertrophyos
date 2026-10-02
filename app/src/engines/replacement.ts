import { EXERCISES } from '../db/content'
import { muscleName } from '../lib/muscleMap'
import { exerciseMatchesAnyLimitation } from '../lib/limitations'
import { isStapleExercise, stapleRank } from '../lib/stapleExercises'
import { GENERATOR_CONFIG, scoreExerciseFeedback } from './generator'
import type { Exercise, ExerciseFeedback, PlanConfig, Variability } from '../types'

const STRENGTH_CATEGORIES = new Set([
  'strength',
  'powerlifting',
  'olympic weightlifting',
  'strongman',
])

const LEVEL_RANK: Record<Exercise['level'], number> = { beginner: 0, intermediate: 1, expert: 2 }
const EXPERIENCE_RANK: Record<PlanConfig['experience'], number> = {
  beginner: 0,
  intermediate: 1,
  advanced: 2,
}

/** Tunable ranking weights for the session-level replacement picker. */
export interface ReplacementConfig {
  maxCandidates: number
  primaryMuscleBonus: number
  supportingMuscleBonus: number
  sameMechanicBonus: number
  sameEquipmentBonus: number
  consistentRecentBonus: number
  variedNoveltyBonus: number
  variedRecentPenalty: number
  balancedRecentBonus: number
  balancedNoveltyBonus: number
  /**
   * Widely taught staple lift (`lib/stapleExercises.ts`), or any lift marked "recommend more";
   * "recommend less" removes it. Breaks the many exact score ties that otherwise fell back to
   * alphabetical id order without outweighing a shared primary muscle.
   */
  stapleBonus: number
  /** Per-position deduction so the more canonical staple wins a tie. */
  stapleOrderStep: number
}

export const REPLACEMENT_CONFIG: ReplacementConfig = {
  maxCandidates: 6,
  primaryMuscleBonus: 80,
  supportingMuscleBonus: 32,
  sameMechanicBonus: 18,
  sameEquipmentBonus: 12,
  consistentRecentBonus: 24,
  variedNoveltyBonus: 24,
  variedRecentPenalty: 8,
  balancedRecentBonus: 4,
  balancedNoveltyBonus: 4,
  stapleBonus: 40,
  stapleOrderStep: 0.01,
}

export interface ReplacementCandidate {
  exercise: Exercise
  score: number
  reasons: string[]
}

export interface ReplacementInput {
  plan: PlanConfig
  /** Qualifying logged-set timestamps per exercise; omitted while history is unavailable. */
  recentExerciseTimestampsById?: ReadonlyMap<string, readonly number[]>
  /** Captured at the UI boundary so ranking stays deterministic and recent rows can expire. */
  now?: number
  exerciseFeedbackById?: ReadonlyMap<string, ExerciseFeedback>
  config?: ReplacementConfig
}

function isRecentlyUsed(exerciseId: string, input: ReplacementInput): boolean | undefined {
  const history = input.recentExerciseTimestampsById
  const now = input.now
  if (history === undefined || now === undefined || !Number.isFinite(now)) return undefined
  const cutoff = now - GENERATOR_CONFIG.recentExerciseWindowDays * 86_400_000
  return (history.get(exerciseId) ?? []).some(
    (loggedAt) => Number.isFinite(loggedAt) && loggedAt >= cutoff && loggedAt <= now,
  )
}

function sameCategoryFamily(current: Exercise, candidate: Exercise): boolean {
  if (STRENGTH_CATEGORIES.has(current.category)) return STRENGTH_CATEGORIES.has(candidate.category)
  return current.category === candidate.category
}

function isEligible(candidate: Exercise, current: Exercise, plan: PlanConfig): boolean {
  if (candidate.id === current.id) return false
  if (!sameCategoryFamily(current, candidate)) return false
  if (LEVEL_RANK[candidate.level] > EXPERIENCE_RANK[plan.experience] + 1) return false
  if (exerciseMatchesAnyLimitation(candidate, plan.limitationTags)) return false
  if (plan.bodyweightOnly) return candidate.equipment === 'body only'
  if (plan.equipment.length > 0 && !plan.equipment.includes(candidate.equipment ?? '')) {
    return false
  }
  return true
}

function muscleIds(exercise: Exercise, role?: Exercise['muscles'][number]['role']): Set<number> {
  return new Set(
    exercise.muscles
      .filter((muscle) => role == null || muscle.role === role)
      .map((muscle) => muscle.muscleGroupId),
  )
}

function intersection(a: Set<number>, b: Set<number>): Set<number> {
  return new Set([...a].filter((id) => b.has(id)))
}

function movementReasons(
  current: Exercise,
  candidate: Exercise,
  sharedPrimary: Set<number>,
  sharedSupporting: Set<number>,
  feedback: ExerciseFeedback | undefined,
  recent: boolean | undefined,
  variability: Variability,
): string[] {
  const reasons: string[] = []
  if (sharedPrimary.size > 0) {
    reasons.push(`Shares primary ${[...sharedPrimary].map(muscleName).join(', ')}`)
  }
  if (sharedSupporting.size > 0) {
    reasons.push(`Shares ${[...sharedSupporting].map(muscleName).join(', ')}`)
  }
  if (current.mechanic != null && current.mechanic === candidate.mechanic) {
    reasons.push(`Same ${current.mechanic} movement`)
  }
  if (current.equipment != null && current.equipment === candidate.equipment) {
    reasons.push(`Same ${current.equipment} equipment`)
  }
  if (isStapleExercise(candidate.id) && feedback?.recommendation !== 'less') reasons.push('Widely used staple lift')
  if (feedback?.recommendation === 'more') reasons.push('Marked as recommended more')
  if (feedback?.recommendation === 'less') reasons.push('Marked as recommended less')
  if (feedback?.recommendation === 'exclude') reasons.push('Excluded preference fallback')
  if (variability === 'consistent' && recent) reasons.push('Keeps a familiar movement')
  if (variability === 'varied' && recent === false) reasons.push('Adds movement variety')
  return reasons
}

function scoreCandidate(
  current: Exercise,
  candidate: Exercise,
  sharedPrimary: Set<number>,
  sharedSupporting: Set<number>,
  input: ReplacementInput,
  recent: boolean | undefined,
  cfg: ReplacementConfig,
): number {
  let score =
    sharedPrimary.size * cfg.primaryMuscleBonus +
    sharedSupporting.size * cfg.supportingMuscleBonus
  if (current.mechanic != null && current.mechanic === candidate.mechanic) {
    score += cfg.sameMechanicBonus
  }
  if (current.equipment != null && current.equipment === candidate.equipment) {
    score += cfg.sameEquipmentBonus
  }

  if (recent !== undefined) {
    if (input.plan.exerciseVariability === 'consistent') {
      if (recent) score += cfg.consistentRecentBonus
    } else if (input.plan.exerciseVariability === 'varied') {
      score += recent ? -cfg.variedRecentPenalty : cfg.variedNoveltyBonus
    } else {
      score += recent ? cfg.balancedRecentBonus : cfg.balancedNoveltyBonus
    }
  }

  const feedback = input.exerciseFeedbackById?.get(candidate.id)
  score += scoreExerciseFeedback(feedback, GENERATOR_CONFIG)
  if (feedback?.recommendation === 'more' || (feedback?.recommendation !== 'less' && isStapleExercise(candidate.id))) {
    score += cfg.stapleBonus - stapleRank(candidate.id) * cfg.stapleOrderStep
  }
  return score
}

/**
 * Return deterministic, eligible alternatives for one planned exercise.
 * This function is pure with respect to its arguments and the immutable content
 * list; it does not read or write IndexedDB.
 */
export function listReplacementCandidates(
  current: Exercise,
  input: ReplacementInput,
): ReplacementCandidate[] {
  const cfg = input.config ?? REPLACEMENT_CONFIG
  const currentMuscles = muscleIds(current)
  const currentPrimary = muscleIds(current, 'primary')
  const candidatePool = EXERCISES.filter((candidate) => {
    if (!isEligible(candidate, current, input.plan)) return false
    return intersection(currentMuscles, muscleIds(candidate)).size > 0
  })
  const preferredPool = candidatePool.filter(
    (candidate) => input.exerciseFeedbackById?.get(candidate.id)?.recommendation !== 'exclude',
  )
  const pool = preferredPool.length > 0 ? preferredPool : candidatePool

  return pool
    .map((candidate) => {
      const candidatePrimary = muscleIds(candidate, 'primary')
      const shared = intersection(currentMuscles, muscleIds(candidate))
      const sharedPrimary = intersection(currentPrimary, candidatePrimary)
      const sharedSupporting = new Set([...shared].filter((id) => !sharedPrimary.has(id)))
      const feedback = input.exerciseFeedbackById?.get(candidate.id)
      const recent = isRecentlyUsed(candidate.id, input)
      return {
        exercise: candidate,
        score: scoreCandidate(current, candidate, sharedPrimary, sharedSupporting, input, recent, cfg),
        reasons: movementReasons(
          current,
          candidate,
          sharedPrimary,
          sharedSupporting,
          feedback,
          recent,
          input.plan.exerciseVariability,
        ),
      }
    })
    .sort((a, b) => b.score - a.score || a.exercise.id.localeCompare(b.exercise.id))
    .slice(0, Math.max(0, Math.floor(cfg.maxCandidates)))
}
