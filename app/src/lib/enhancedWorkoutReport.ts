import { db } from '../db/db'
import { plural } from './plural'
import { setSegmentsBySet } from '../db/operations'
import { getExercise } from '../db/content'
import { formatWeight, kgToDisplay } from './units'
import { formatActivityDuration } from './activity'
import { totalVolumeKg, type SetSegmentsBySet } from './volume'
import { estimateCalories, workoutDurationMin } from '../engines/calories'
import { findPRSetIds, setEst1RM, STRENGTH_CONFIG } from '../engines/strength'
import { computeWeeklyTargets } from '../engines/targets'
import { computeRecovery, RECOVERY_CONFIG } from '../engines/recovery'
import { muscleName } from './muscleMap'
import { inferSetType, parseSetType, SET_TYPE_LABELS } from './setType'
import { filterSetsAt, workoutReportAsOf } from './historyTime'
import type { Units, ExerciseSet, SetType, WorkoutExercise } from '../types'

const DAY_MS = 86_400_000

export interface EnhancedWorkoutReport {
  workoutId: string
  workoutName: string
  completedAt: number | null
  durationMin?: number
  volumeKg: number
  calories: number
  units: Units
  /** Additive derived count; older in-memory fixtures/reports fall back to detail length. */
  completedExerciseCount?: number
  
  // Enhanced sections
  prs: PRSection[]
  muscleTargetProgress: MuscleTargetProgressSection
  recoveryImpact: RecoveryImpactSection
  nextSessionHints: NextSessionHint[]
  
  // Basic exercise summary (compatible with existing format)
  exercises: ExerciseSummary[]
}

export interface PRSection {
  exerciseId: string
  exerciseName: string
  prType: 'est1RM' | 'reps' | 'volume'
  value: number
  previousBest?: number
  setDetails: {
    reps: number | null
    weightKg: number | null
    multiplier: number
  }
}

export interface MuscleTargetProgressSection {
  weekStart: number
  weekEnd: number
  muscles: {
    muscleGroupId: number
    muscleName: string
    target: number
    completed: number
    progressPct: number
    status: 'behind' | 'met' | 'exceeded'
  }[]
  overallPct: number
  goalsHit: number
  totalMuscles: number
}

export interface RecoveryImpactSection {
  muscles: {
    muscleGroupId: number
    muscleName: string
    recoveredPct: number
    fatigue: number
    status: 'fresh' | 'recovering' | 'fatigued'
    lastTrainedAt: number | null
  }[]
  overallRecovery: number
  mostFatiguedMuscles: string[]
  mostFreshMuscles: string[]
}

export interface NextSessionHint {
  type: 'muscle_focus' | 'recovery_advisory' | 'progression' | 'technique'
  priority: 'high' | 'medium' | 'low'
  message: string
  suggestion?: string
}

export interface ExerciseSummary {
  name: string
  sets: {
    reps: number | null
    weightKg: number | null
    isWarmup: boolean
    multiplier: number
    partialReps?: number | null
    setType?: ExerciseSet['setType']
    rir?: number | null
    hitFailure?: boolean | null
    durationS?: number | null
    distanceM?: number | null
    incline?: number | null
    resistance?: number | null
  }[]
}

function finitePositive(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null
}

function finiteNonNegative(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null
}

function positiveWhole(value: number | null | undefined): number | null {
  const finite = finitePositive(value)
  if (finite == null) return null
  const rounded = Math.round(finite)
  return rounded > 0 ? rounded : null
}

function reportSetType(set: Pick<ExerciseSet, 'setType' | 'isWarmup' | 'durationS'>): SetType {
  return parseSetType(set.setType) ?? inferSetType({
    isWarmup: set.isWarmup === true,
    durationS: finiteNonNegative(set.durationS) ?? null,
  })
}

/** Rows eligible for rep/load-derived report sections. Timed and warm-up detail remains visible. */
function isReportWorkingSet(set: ExerciseSet): boolean {
  const type = reportSetType(set)
  return type !== 'warmup' && type !== 'timed' && positiveWhole(set.reps) != null
}

function sourceOrder(value: number): number {
  return Number.isInteger(value) && value >= 0 ? value : Number.POSITIVE_INFINITY
}

function compareWorkoutExercises(a: WorkoutExercise, b: WorkoutExercise): number {
  const aOrder = sourceOrder(a.orderIndex)
  const bOrder = sourceOrder(b.orderIndex)
  return aOrder - bOrder || a.id.localeCompare(b.id)
}

function compareExerciseSets(a: ExerciseSet, b: ExerciseSet): number {
  const aIndex = sourceOrder(a.setIndex)
  const bIndex = sourceOrder(b.setIndex)
  const aLoggedAt = Number.isFinite(a.loggedAt) ? a.loggedAt : Number.POSITIVE_INFINITY
  const bLoggedAt = Number.isFinite(b.loggedAt) ? b.loggedAt : Number.POSITIVE_INFINITY
  return aIndex - bIndex || aLoggedAt - bLoggedAt || a.id.localeCompare(b.id)
}

function safeWorkoutVolume(
  sets: ExerciseSet[],
  segmentsBySet: SetSegmentsBySet | undefined,
  asOf: number,
): number {
  return sets.reduce((sum, set) => {
    const contribution = totalVolumeKg([set], segmentsBySet, asOf)
    return sum + (finiteNonNegative(contribution) ?? 0)
  }, 0)
}

function localWeekBounds(now: number): { start: number; end: number } {
  const startDate = new Date(now)
  startDate.setHours(0, 0, 0, 0)
  const dayFromMon = (startDate.getDay() + 6) % 7
  startDate.setDate(startDate.getDate() - dayFromMon)
  const endDate = new Date(startDate)
  endDate.setDate(endDate.getDate() + 7)
  return { start: startDate.getTime(), end: endDate.getTime() }
}

/**
 * Build an enhanced workout report with PRs, muscle target progress, recovery impact,
 * and next-session hints.
 */
export async function buildEnhancedWorkoutReport(
  workoutId: string,
  options?: {
    bodyweightKg?: number
    experience?: 'beginner' | 'intermediate' | 'advanced'
    goal?: 'build_muscle' | 'strength' | 'endurance' | 'general'
  }
): Promise<EnhancedWorkoutReport> {
  // Fetch workout data
  const workout = await db.workouts.get(workoutId)
  if (!workout) {
    throw new Error(`Workout ${workoutId} not found`)
  }
  const now = Date.now()
  const reportAt = workoutReportAsOf(workout, now)

  // Fetch workout exercises and sets
  const workoutExercises = (await db.workoutExercises
    .where('workoutId')
    .equals(workoutId)
    .sortBy('orderIndex'))
    .sort(compareWorkoutExercises)

  const allSets: ExerciseSet[] = []
  const exerciseIdByWe = new Map<string, string>()
  const exerciseBlocks: Array<{
    we: WorkoutExercise
    exercise: ReturnType<typeof getExercise>
    sets: ExerciseSet[]
  }> = []

  for (const we of workoutExercises) {
    const queriedSets = await db.exerciseSets
      .where('workoutExerciseId')
      .equals(we.id)
      .sortBy('setIndex')
    const sets = filterSetsAt(queriedSets, reportAt).sort(compareExerciseSets)
    
    allSets.push(...sets)
    exerciseIdByWe.set(we.id, we.exerciseId)
    exerciseBlocks.push({
      we,
      exercise: getExercise(we.exerciseId),
      sets,
    })
  }

  // The selected workout owns the local detail and session metrics above. The derived target and
  // recovery sections need the complete logged history, though, so a report for one workout does
  // not erase the contribution of earlier sessions. Keep the history as-of the completed session
  // so opening an older report cannot apply later workouts to its recovery state.
  /*
   * Windowed, not the whole log. Both consumers of this history are bounded: the target section
   * looks at the week containing `reportAt`, and the recovery section at the capacity window ending
   * there. PR qualification uses its own indexed same-exercise history read below, so it does not
   * expand this shared target/recovery window.
   *
   * The window is anchored to `reportAt` rather than to now, which is what preserves the behaviour
   * the comment above describes: opening an old report must not apply later workouts to its
   * recovery state, and must still see the sessions that preceded it.
   *
   * Measured at three-year scale (625 workouts / 15,000 sets), reading both tables in full cost
   * 132-238 ms on every workout-detail view, against ~16 ms for the indexed window.
   */
  const historyWindowDays = Math.max(RECOVERY_CONFIG.capacityWindowDays, 7)
  const historyFrom = reportAt - historyWindowDays * DAY_MS
  const historySets = (await db.exerciseSets
    .where('loggedAt')
    .between(historyFrom, reportAt, true, true)
    .toArray())
    .sort(compareExerciseSets)
  // Only the slots those sets belong to, instead of every slot ever logged.
  const historyWeIds = [...new Set(historySets.map((set) => set.workoutExerciseId))]
  const historyWorkoutExercises = await db.workoutExercises.bulkGet(historyWeIds)
  const historyExerciseIdByWe = new Map<string, string>()
  const historyWorkoutIdByWe = new Map<string, string>()
  for (const we of historyWorkoutExercises) {
    if (!we) continue
    historyExerciseIdByWe.set(we.id, we.exerciseId)
    historyWorkoutIdByWe.set(we.id, we.workoutId)
  }
  for (const we of workoutExercises) {
    historyExerciseIdByWe.set(we.id, we.exerciseId)
    historyWorkoutIdByWe.set(we.id, we.workoutId)
  }
  const historySetsAtReport = filterSetsAt(historySets, reportAt)
  const segmentsBySet = await setSegmentsBySet(
    [...new Set([...allSets, ...historySetsAtReport].map((set) => set.id))],
  )

  /*
   * A report may DISPLAY only PR sets from the selected workout, but "personal" still means the
   * set beat that exercise's prior history. Load only the indexed histories for exercises present
   * in this session; this avoids the old whole-database scan while preventing the first set in
   * every workout from being mislabeled as a PR. The as-of boundary also keeps a later set from
   * rewriting an older report.
   */
  const currentWorkingSets = allSets.filter(isReportWorkingSet)
  const currentExerciseIds = [...new Set(
    currentWorkingSets.flatMap((set) => {
      const exerciseId = exerciseIdByWe.get(set.workoutExerciseId)
      return exerciseId == null ? [] : [exerciseId]
    }),
  )]
  let prHistorySets: ExerciseSet[] = []
  const prExerciseIdByWe = new Map(exerciseIdByWe)
  if (currentExerciseIds.length > 0) {
    const relatedSlots = (await db.workoutExercises
      .where('exerciseId')
      .anyOf(currentExerciseIds)
      .toArray())
      .sort(compareWorkoutExercises)
    const relatedSlotIds = [...new Set(relatedSlots.map((slot) => slot.id))]
    for (const slot of relatedSlots) prExerciseIdByWe.set(slot.id, slot.exerciseId)
    if (relatedSlotIds.length > 0) {
      prHistorySets = filterSetsAt(
        await db.exerciseSets.where('workoutExerciseId').anyOf(relatedSlotIds).toArray(),
        reportAt,
      ).sort(compareExerciseSets)
    }
  }
  // Defensive fallback for an inconsistent secondary index: current source rows must remain
  // eligible even if their slot was absent from the indexed history query.
  const prHistoryById = new Map(prHistorySets.map((set) => [set.id, set]))
  for (const set of currentWorkingSets) prHistoryById.set(set.id, set)
  prHistorySets = [...prHistoryById.values()].sort(compareExerciseSets)

  // Get user settings
  const settings = await db.settings.get('singleton')
  const plan = await db.planConfig.get('singleton')
  
  const requestedBodyweightKg = options?.bodyweightKg ?? settings?.bodyweightKg
  const bodyweightKg = finitePositive(requestedBodyweightKg) ?? 70
  const requestedExperience = options?.experience ?? plan?.experience
  const experience = requestedExperience === 'beginner' || requestedExperience === 'advanced'
    ? requestedExperience
    : 'intermediate'
  const requestedGoal = options?.goal ?? plan?.goal
  const goal = requestedGoal === 'strength' || requestedGoal === 'endurance' || requestedGoal === 'general'
    ? requestedGoal
    : 'build_muscle'
  const units: Units = settings?.units === 'lb' ? 'lb' : 'kg'

  // Calculate basic metrics
  const volumeKg = safeWorkoutVolume(allSets, segmentsBySet, reportAt)
  const durationMin = workoutDurationMin(workout.startedAt, workout.completedAt)
  const completedExerciseCount = new Set(
    allSets
      .filter((set) => reportSetType(set) !== 'warmup')
      .map((set) => set.workoutExerciseId),
  ).size
  const calories = finiteNonNegative(
    estimateCalories(allSets, bodyweightKg, durationMin),
  ) ?? 0

  // 1. Detect PRs
  const prs = await detectPRs(
    currentWorkingSets,
    exerciseIdByWe,
    prHistorySets,
    prExerciseIdByWe,
    bodyweightKg,
  )

  // 2. Compute muscle target progress for current week
  const muscleTargetProgress = await computeMuscleTargetProgress(
    historySetsAtReport.filter(isReportWorkingSet),
    historyExerciseIdByWe,
    reportAt,
    goal
  )

  // 3. Compute recovery impact
  const recoveryImpact = await computeRecoveryImpact(
    historySetsAtReport,
    historyExerciseIdByWe,
    historyWorkoutIdByWe,
    bodyweightKg,
    experience,
    reportAt,
    segmentsBySet,
  )

  // 4. Generate next-session hints
  const nextSessionHints = generateNextSessionHints(
    prs,
    muscleTargetProgress,
    recoveryImpact
  )

  // Build exercise summaries (compatible with existing format)
  const exercises: ExerciseSummary[] = exerciseBlocks.map(({ exercise, sets }) => ({
    name: exercise?.name ?? 'Unknown Exercise',
    sets: sets.map((set) => {
      const setType = reportSetType(set)
      const durationS = finitePositive(set.durationS)
      return {
        reps: positiveWhole(set.reps),
        weightKg: finiteNonNegative(set.weightKg),
        isWarmup: set.isWarmup || setType === 'warmup',
        multiplier: finitePositive(set.multiplier) ?? 1,
        partialReps: positiveWhole(set.partialReps),
        setType,
        rir: finiteNonNegative(set.rir),
        hitFailure: set.hitFailure === true,
        ...(durationS == null ? {} : {
          durationS,
          distanceM: finiteNonNegative(set.distanceM),
          incline: finiteNonNegative(set.incline),
          resistance: finiteNonNegative(set.resistance),
        }),
      }
    }),
  }))

  return {
    workoutId,
    workoutName: workout.name,
    completedAt: workout.completedAt,
    durationMin,
    volumeKg,
    calories,
    units,
    completedExerciseCount,
    prs,
    muscleTargetProgress,
    recoveryImpact,
    nextSessionHints,
    exercises,
  }
}

/**
 * Detect personal records (PRs) from workout sets
 */
async function detectPRs(
  currentSets: ExerciseSet[],
  currentExerciseIdByWe: Map<string, string>,
  historySets: ExerciseSet[],
  historyExerciseIdByWe: Map<string, string>,
  bodyweightKg: number,
): Promise<PRSection[]> {
  const prs: PRSection[] = []

  const historyByExercise = new Map<string, ExerciseSet[]>()
  for (const set of historySets) {
    if (!isReportWorkingSet(set)) continue
    const exerciseId = historyExerciseIdByWe.get(set.workoutExerciseId)
    if (!exerciseId) continue
    const exerciseSets = historyByExercise.get(exerciseId) ?? []
    exerciseSets.push(set)
    historyByExercise.set(exerciseId, exerciseSets)
  }

  const prSetIdsByExercise = new Map<string, Set<string>>()
  for (const [exerciseId, exerciseSets] of historyByExercise) {
    const exercise = getExercise(exerciseId)
    if (!exercise) continue
    prSetIdsByExercise.set(
      exerciseId,
      findPRSetIds(
        [...exerciseSets].sort((a, b) =>
          a.loggedAt - b.loggedAt || a.setIndex - b.setIndex || a.id.localeCompare(b.id)),
        exerciseId,
        bodyweightKg,
        STRENGTH_CONFIG,
      ),
    )
  }

  const emittedSetIds = new Set<string>()
  for (const set of currentSets) {
    if (!isReportWorkingSet(set) || emittedSetIds.has(set.id)) continue
    const exerciseId = currentExerciseIdByWe.get(set.workoutExerciseId)
    if (!exerciseId || !prSetIdsByExercise.get(exerciseId)?.has(set.id)) continue
    const exercise = getExercise(exerciseId)
    if (!exercise) continue
    const estimatedOneRepMax = setEst1RM(set, exerciseId, bodyweightKg, STRENGTH_CONFIG)
    if (!Number.isFinite(estimatedOneRepMax) || estimatedOneRepMax <= 0) continue
    emittedSetIds.add(set.id)
    prs.push({
      exerciseId,
      exerciseName: exercise.name,
      prType: 'est1RM',
      value: estimatedOneRepMax,
      setDetails: {
        reps: positiveWhole(set.reps),
        weightKg: finiteNonNegative(set.weightKg),
        multiplier: finitePositive(set.multiplier) ?? 1,
      },
    })
  }

  return prs
}

/**
 * Compute muscle target progress for the current week
 */
async function computeMuscleTargetProgress(
  sets: ExerciseSet[],
  exerciseIdByWe: Map<string, string>,
  now: number,
  goal: 'build_muscle' | 'strength' | 'endurance' | 'general'
): Promise<MuscleTargetProgressSection> {
  const { start: weekStart, end: weekEnd } = localWeekBounds(now)

  // Compute weekly targets
  const { muscles: targetMuscles, overallPct: derivedOverallPct } = computeWeeklyTargets(
    sets,
    exerciseIdByWe,
    { weekStart, weekEnd, goal }
  )

  // Format muscle progress data
  const muscles = targetMuscles.map(muscle => {
    const target = finiteNonNegative(muscle.target) ?? 0
    const completed = finiteNonNegative(muscle.completed) ?? 0
    const progressPct = target > 0 ? Math.min(100, (completed / target) * 100) : 0
    let status: 'behind' | 'met' | 'exceeded' = 'behind'
    if (target > 0 && completed >= target) {
      status = completed > target ? 'exceeded' : 'met'
    }

    return {
      muscleGroupId: muscle.muscleGroupId,
      muscleName: muscleName(muscle.muscleGroupId),
      target,
      completed,
      progressPct,
      status,
    }
  }).sort((a, b) => a.muscleGroupId - b.muscleGroupId || a.muscleName.localeCompare(b.muscleName))

  const goalsHit = muscles.filter(m => m.status === 'met' || m.status === 'exceeded').length
  const overallPct = Math.min(100, finiteNonNegative(derivedOverallPct) ?? 0)

  return {
    weekStart,
    weekEnd,
    muscles,
    overallPct,
    goalsHit,
    totalMuscles: muscles.length,
  }
}

/**
 * Compute recovery impact from the workout
 */
async function computeRecoveryImpact(
  sets: ExerciseSet[],
  exerciseIdByWe: Map<string, string>,
  workoutIdByWe: Map<string, string>,
  bodyweightKg: number,
  experience: 'beginner' | 'intermediate' | 'advanced',
  now: number,
  segmentsBySet?: SetSegmentsBySet,
): Promise<RecoveryImpactSection> {
  // Compute recovery state
  const recoveryStates = computeRecovery(sets, exerciseIdByWe, {
    now,
    bodyweightKg,
    experience,
    workoutIdByWe,
    segmentsBySet,
    config: RECOVERY_CONFIG,
  })

  // Format recovery data
  const muscles = recoveryStates.map(state => {
    const recoveredPct = Math.min(100, finiteNonNegative(state.recoveredPct) ?? 100)
    const fatigue = finiteNonNegative(state.fatigue) ?? 0
    let status: 'fresh' | 'recovering' | 'fatigued' = 'fresh'
    if (recoveredPct >= 90) {
      status = 'fresh'
    } else if (recoveredPct >= 70) {
      status = 'recovering'
    } else {
      status = 'fatigued'
    }

    return {
      muscleGroupId: state.muscleGroupId,
      muscleName: muscleName(state.muscleGroupId),
      recoveredPct,
      fatigue,
      status,
      lastTrainedAt: finiteNonNegative(state.lastTrainedAt),
    }
  }).sort((a, b) => a.muscleGroupId - b.muscleGroupId || a.muscleName.localeCompare(b.muscleName))

  // Calculate overall recovery (average of all muscles)
  const overallRecovery = muscles.length === 0
    ? 100
    : Math.round(muscles.reduce((sum, m) => sum + m.recoveredPct, 0) / muscles.length)

  // Identify most fatigued and fresh muscles
  const mostFatiguedMuscles = muscles
    .filter(m => m.status === 'fatigued')
    .sort((a, b) => a.recoveredPct - b.recoveredPct || a.muscleGroupId - b.muscleGroupId)
    .slice(0, 3)
    .map(m => m.muscleName)

  const mostFreshMuscles = muscles
    .filter(m => m.status === 'fresh')
    .sort((a, b) => b.recoveredPct - a.recoveredPct || a.muscleGroupId - b.muscleGroupId)
    .slice(0, 3)
    .map(m => m.muscleName)

  return {
    muscles,
    overallRecovery,
    mostFatiguedMuscles,
    mostFreshMuscles,
  }
}

/**
 * Generate next-session hints based on workout data
 */
function generateNextSessionHints(
  prs: PRSection[],
  muscleTargetProgress: MuscleTargetProgressSection,
  recoveryImpact: RecoveryImpactSection,
): NextSessionHint[] {
  const hints: NextSessionHint[] = []

  // Hint 1: Muscle focus based on weekly targets
  const behindMuscles = muscleTargetProgress.muscles
    .filter(m => m.status === 'behind')
    .sort((a, b) => a.progressPct - b.progressPct || a.muscleGroupId - b.muscleGroupId)

  if (behindMuscles.length > 0) {
    const topMuscle = behindMuscles[0]
    hints.push({
      type: 'muscle_focus',
      priority: 'high',
      message: `${topMuscle.muscleName} is behind weekly target (${topMuscle.progressPct.toFixed(0)}%)`,
      suggestion: `Consider focusing on ${topMuscle.muscleName} in your next session`,
    })
  }

  // Hint 2: Recovery advisory
  const fatiguedMuscles = recoveryImpact.muscles.filter(m => m.status === 'fatigued')
  if (fatiguedMuscles.length > 0) {
    const mostFatigued = fatiguedMuscles.sort((a, b) => a.recoveredPct - b.recoveredPct)[0]
    if (mostFatigued) {
      hints.push({
        type: 'recovery_advisory',
        priority: mostFatigued.recoveredPct < 30 ? 'high' : 'medium',
        message: `${mostFatigued.muscleName} is fatigued (${mostFatigued.recoveredPct}% recovered)`,
        suggestion: `Allow extra recovery time for ${mostFatigued.muscleName}`,
      })
    }
  }

  // Hint 3: Progression based on PRs
  if (prs.length > 0) {
    const latestPR = prs[prs.length - 1] // Assuming PRs are in chronological order
    hints.push({
      type: 'progression',
      priority: 'medium',
      message: `New PR set on ${latestPR.exerciseName}`,
      suggestion: `Consider progressive overload on ${latestPR.exerciseName} next session`,
    })
  }

  // Hint 4: General recovery hint if overall recovery is low
  if (recoveryImpact.overallRecovery < 80) {
    hints.push({
      type: 'recovery_advisory',
      priority: 'medium',
      message: `Overall recovery is ${recoveryImpact.overallRecovery}%`,
      suggestion: 'Consider a lighter session or active recovery',
    })
  }

  return hints
}

/**
 * Convert enhanced report to plain text format (backward compatibility)
 */
export function enhancedReportToText(report: EnhancedWorkoutReport): string {
  const completedAt = finiteNonNegative(report.completedAt)
  const volumeKg = finiteNonNegative(report.volumeKg) ?? 0
  const completedExerciseCount = Math.min(
    report.exercises.length,
    Math.round(finiteNonNegative(report.completedExerciseCount) ?? report.exercises.length),
  )
  const lines: string[] = [
    report.workoutName,
    completedAt == null ? 'Not completed' : new Date(completedAt).toLocaleString(),
    `${plural(completedExerciseCount, 'exercise')} - ${formatWeight(volumeKg, report.units, 0)} volume`,
  ]

  const durationMin = positiveWhole(report.durationMin)
  if (durationMin != null) {
    lines.push(`${durationMin} min`)
  }
  const calories = positiveWhole(report.calories)
  if (calories != null) {
    lines.push(`${calories} kcal`)
  }

  // PRs section
  if (report.prs.length > 0) {
    lines.push('', '🏆 Personal Records:')
    report.prs.forEach(pr => {
      const weightKg = finiteNonNegative(pr.setDetails.weightKg)
      const weight = weightKg != null
        ? ` x ${Number(kgToDisplay(weightKg, report.units).toFixed(1))} ${report.units}`
        : ''
      const repsValue = positiveWhole(pr.setDetails.reps)
      const reps = repsValue == null ? '-' : `${repsValue} reps`
      const prValue = finiteNonNegative(pr.value) ?? 0
      lines.push(`  ${pr.exerciseName}: ${reps}${weight} (est 1RM: ${formatWeight(prValue, report.units, 1)})`)
    })
  }

  // Muscle target progress section
  lines.push('', '🎯 Weekly Muscle Targets:')
  const targetOverall = Math.min(100, finiteNonNegative(report.muscleTargetProgress.overallPct) ?? 0)
  const goalsHit = Math.round(finiteNonNegative(report.muscleTargetProgress.goalsHit) ?? 0)
  const totalMuscles = Math.round(finiteNonNegative(report.muscleTargetProgress.totalMuscles) ?? 0)
  lines.push(`  Overall: ${targetOverall}% complete`)
  lines.push(`  Goals hit: ${goalsHit}/${totalMuscles} muscles`)
  
  const behindMuscles = report.muscleTargetProgress.muscles.filter(m => m.status === 'behind')
  if (behindMuscles.length > 0) {
    lines.push('  Behind: ' + behindMuscles.map(m => m.muscleName).join(', '))
  }

  // Recovery impact section
  lines.push('', '💪 Recovery Impact:')
  const overallRecovery = Math.min(100, finiteNonNegative(report.recoveryImpact.overallRecovery) ?? 100)
  lines.push(`  Overall recovery: ${overallRecovery}%`)
  
  if (report.recoveryImpact.mostFatiguedMuscles.length > 0) {
    lines.push(`  Most fatigued: ${report.recoveryImpact.mostFatiguedMuscles.join(', ')}`)
  }
  if (report.recoveryImpact.mostFreshMuscles.length > 0) {
    lines.push(`  Most fresh: ${report.recoveryImpact.mostFreshMuscles.join(', ')}`)
  }

  // Next session hints
  if (report.nextSessionHints.length > 0) {
    lines.push('', '💡 Next Session Hints:')
    report.nextSessionHints.forEach(hint => {
      const priorityIcon = hint.priority === 'high' ? '🔴' : hint.priority === 'medium' ? '🟡' : '🟢'
      lines.push(`  ${priorityIcon} ${hint.message}`)
      if (hint.suggestion) {
        lines.push(`     → ${hint.suggestion}`)
      }
    })
  }

  // Exercise details
  lines.push('', '📊 Exercise Details:')
  for (const exercise of report.exercises) {
    lines.push('', exercise.name)
    exercise.sets.forEach((set, index) => {
      const setType = parseSetType(set.setType) ?? (set.isWarmup ? 'warmup' : 'normal')
      const slot = set.isWarmup || setType === 'warmup' ? `W${index + 1}` : `${index + 1}`
      const repCount = positiveWhole(set.reps)
      const reps = repCount == null ? '-' : `${repCount} reps`
      const partialCount = positiveWhole(set.partialReps)
      const partialReps = partialCount == null ? '' : ` +${partialCount} partial`
      const weightKg = finitePositive(set.weightKg)
      const weight = weightKg != null
        ? ` x ${Number(kgToDisplay(weightKg, report.units).toFixed(1))} ${report.units}`
        : ''
      const multiplierValue = finitePositive(set.multiplier) ?? 1
      const multiplier = multiplierValue !== 1 ? ` (x${multiplierValue})` : ''
      const typeLabel = setType !== 'normal' ? ` · ${SET_TYPE_LABELS[setType]}` : ''
      const durationS = finitePositive(set.durationS)
      const performance = durationS == null
        ? `${reps}${partialReps}${weight}${multiplier}`
        : formatActivityDuration(durationS)
      const activityMetrics = durationS == null ? [] : [
        finiteNonNegative(set.distanceM) != null ? `${set.distanceM} m` : '',
        finiteNonNegative(set.incline) != null ? `Incline ${set.incline}%` : '',
        finiteNonNegative(set.resistance) != null ? `Resistance ${set.resistance}` : '',
      ].filter(Boolean)
      const rir = finiteNonNegative(set.rir)
      const effort = [
        rir != null ? `RIR ${Math.round(rir)}` : '',
        set.hitFailure === true ? 'failure' : '',
      ].filter(Boolean)
      lines.push(`  ${slot}. ${performance}${activityMetrics.length > 0 ? ` · ${activityMetrics.join(' · ')}` : ''}${typeLabel}${effort.length > 0 ? ` - ${effort.join(', ')}` : ''}`)
    })
  }

  return lines.join('\n')
}
