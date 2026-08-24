import { db } from '../db/db'
import { getExercise } from '../db/content'
import { formatWeight, kgToDisplay } from './units'
import { totalVolumeKg } from './volume'
import { estimateCalories } from '../engines/calories'
import { findPRSetIds, setEst1RM, STRENGTH_CONFIG } from '../engines/strength'
import { computeWeeklyTargets } from '../engines/targets'
import { computeRecovery, RECOVERY_CONFIG } from '../engines/recovery'
import { muscleName } from './muscleMap'
import { effectiveSetType, SET_TYPE_LABELS } from './setType'
import { filterSetsAt, workoutReportAsOf } from './historyTime'
import type { Units, ExerciseSet, WorkoutExercise } from '../types'

export interface EnhancedWorkoutReport {
  workoutId: string
  workoutName: string
  completedAt: number | null
  durationMin?: number
  volumeKg: number
  calories: number
  units: Units
  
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
  }[]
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
  const reportAt = workoutReportAsOf(workout, Date.now())

  // Fetch workout exercises and sets
  const workoutExercises = await db.workoutExercises
    .where('workoutId')
    .equals(workoutId)
    .sortBy('orderIndex')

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
    const sets = filterSetsAt(queriedSets, reportAt)
    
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
   * there. `detectPRs` uses the workout's OWN sets, so it is unaffected.
   *
   * The window is anchored to `reportAt` rather than to now, which is what preserves the behaviour
   * the comment above describes: opening an old report must not apply later workouts to its
   * recovery state, and must still see the sessions that preceded it.
   *
   * Measured at three-year scale (625 workouts / 15,000 sets), reading both tables in full cost
   * 132-238 ms on every workout-detail view, against ~16 ms for the indexed window.
   */
  const historyWindowDays = Math.max(RECOVERY_CONFIG.capacityWindowDays, 7)
  const historyFrom = reportAt - historyWindowDays * 86_400_000
  const historySets = await db.exerciseSets
    .where('loggedAt')
    .between(historyFrom, reportAt, true, true)
    .toArray()
  // Only the slots those sets belong to, instead of every slot ever logged.
  const historyWeIds = [...new Set(historySets.map((set) => set.workoutExerciseId))]
  const historyWorkoutExercises = await db.workoutExercises.bulkGet(historyWeIds)
  const historyExerciseIdByWe = new Map<string, string>()
  for (const we of historyWorkoutExercises) if (we) historyExerciseIdByWe.set(we.id, we.exerciseId)
  for (const [workoutExerciseId, exerciseId] of exerciseIdByWe) {
    historyExerciseIdByWe.set(workoutExerciseId, exerciseId)
  }
  const historySetsAtReport = filterSetsAt(historySets, reportAt)

  // Get user settings
  const settings = await db.settings.get('singleton')
  const plan = await db.planConfig.get('singleton')
  
  const bodyweightKg = options?.bodyweightKg ?? settings?.bodyweightKg ?? 70
  const experience = options?.experience ?? plan?.experience ?? 'intermediate'
  const goal = options?.goal ?? plan?.goal ?? 'build_muscle'
  const units = settings?.units ?? 'kg'

  // Calculate basic metrics
  const volumeKg = totalVolumeKg(allSets)
  const durationMin = workout.startedAt && workout.completedAt && workout.completedAt > workout.startedAt
    ? (workout.completedAt - workout.startedAt) / 60000
    : undefined
  const calories = estimateCalories(allSets, bodyweightKg, durationMin)

  // 1. Detect PRs
  const prs = await detectPRs(allSets, exerciseIdByWe, bodyweightKg)

  // 2. Compute muscle target progress for current week
  const muscleTargetProgress = await computeMuscleTargetProgress(
    historySetsAtReport,
    historyExerciseIdByWe,
    reportAt,
    goal
  )

  // 3. Compute recovery impact
  const recoveryImpact = await computeRecoveryImpact(
    historySetsAtReport,
    historyExerciseIdByWe,
    bodyweightKg,
    experience,
    reportAt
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
    sets: sets.map(s => ({
      reps: s.reps,
      weightKg: s.weightKg,
      isWarmup: s.isWarmup,
      multiplier: s.multiplier,
      partialReps: s.partialReps,
      setType: effectiveSetType(s),
      rir: s.rir,
      hitFailure: s.hitFailure,
    })),
  }))

  return {
    workoutId,
    workoutName: workout.name,
    completedAt: workout.completedAt,
    durationMin,
    volumeKg,
    calories,
    units,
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
  sets: ExerciseSet[],
  exerciseIdByWe: Map<string, string>,
  bodyweightKg: number
): Promise<PRSection[]> {
  const prs: PRSection[] = []
  
  // Group sets by exercise
  const setsByExercise = new Map<string, ExerciseSet[]>()
  for (const set of sets) {
    const exId = exerciseIdByWe.get(set.workoutExerciseId)
    if (!exId || set.isWarmup) continue
    
    if (!setsByExercise.has(exId)) {
      setsByExercise.set(exId, [])
    }
    setsByExercise.get(exId)!.push(set)
  }

  // For each exercise, find PRs
  for (const [exerciseId, exerciseSets] of setsByExercise) {
    const exercise = getExercise(exerciseId)
    if (!exercise) continue

    // Use findPRSetIds to detect est1RM PRs
    const prSetIds = findPRSetIds(exerciseSets, exerciseId, bodyweightKg, STRENGTH_CONFIG)
    
    // Find the PR sets
    const prSets = exerciseSets.filter(s => prSetIds.has(s.id))
    
    for (const prSet of prSets) {
      // Display the same canonical est-1RM that identified the PR, including
      // bodyweight proxy loads and the configured rep cap.
      const est1RM = setEst1RM(prSet, exerciseId, bodyweightKg, STRENGTH_CONFIG)
      if (est1RM <= 0) continue
      
      prs.push({
        exerciseId,
        exerciseName: exercise.name,
        prType: 'est1RM',
        value: est1RM,
        setDetails: {
          reps: prSet.reps,
          weightKg: prSet.weightKg,
          multiplier: prSet.multiplier || 1,
        },
      })
    }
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
  // Calculate week bounds (Monday to Monday)
  const date = new Date(now)
  date.setHours(0, 0, 0, 0)
  const dayFromMon = (date.getDay() + 6) % 7 // Monday = 0
  const weekStart = date.getTime() - dayFromMon * 86400000
  const weekEnd = weekStart + 7 * 86400000

  // Compute weekly targets
  const { muscles: targetMuscles, overallPct } = computeWeeklyTargets(
    sets,
    exerciseIdByWe,
    { weekStart, weekEnd, goal }
  )

  // Format muscle progress data
  const muscles = targetMuscles.map(muscle => {
    const progressPct = muscle.target > 0 ? Math.min(100, (muscle.completed / muscle.target) * 100) : 0
    let status: 'behind' | 'met' | 'exceeded' = 'behind'
    if (muscle.completed >= muscle.target) {
      status = muscle.completed > muscle.target ? 'exceeded' : 'met'
    }

    return {
      muscleGroupId: muscle.muscleGroupId,
      muscleName: muscleName(muscle.muscleGroupId),
      target: muscle.target,
      completed: muscle.completed,
      progressPct,
      status,
    }
  })

  const goalsHit = muscles.filter(m => m.status === 'met' || m.status === 'exceeded').length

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
  bodyweightKg: number,
  experience: 'beginner' | 'intermediate' | 'advanced',
  now: number
): Promise<RecoveryImpactSection> {
  // Compute recovery state
  const recoveryStates = computeRecovery(sets, exerciseIdByWe, {
    now,
    bodyweightKg,
    experience,
    config: RECOVERY_CONFIG,
  })

  // Format recovery data
  const muscles = recoveryStates.map(state => {
    let status: 'fresh' | 'recovering' | 'fatigued' = 'fresh'
    if (state.recoveredPct >= 90) {
      status = 'fresh'
    } else if (state.recoveredPct >= 70) {
      status = 'recovering'
    } else {
      status = 'fatigued'
    }

    return {
      muscleGroupId: state.muscleGroupId,
      muscleName: muscleName(state.muscleGroupId),
      recoveredPct: state.recoveredPct,
      fatigue: state.fatigue,
      status,
      lastTrainedAt: state.lastTrainedAt,
    }
  })

  // Calculate overall recovery (average of all muscles)
  const overallRecovery = Math.round(
    muscles.reduce((sum, m) => sum + m.recoveredPct, 0) / muscles.length
  )

  // Identify most fatigued and fresh muscles
  const mostFatiguedMuscles = muscles
    .filter(m => m.status === 'fatigued')
    .sort((a, b) => a.recoveredPct - b.recoveredPct)
    .slice(0, 3)
    .map(m => m.muscleName)

  const mostFreshMuscles = muscles
    .filter(m => m.status === 'fresh')
    .sort((a, b) => b.recoveredPct - a.recoveredPct)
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
    .sort((a, b) => b.progressPct - a.progressPct) // Most behind first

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
  const lines: string[] = [
    report.workoutName,
    report.completedAt ? new Date(report.completedAt).toLocaleString() : 'Not completed',
    `${report.exercises.length} exercises - ${formatWeight(report.volumeKg, report.units, 0)} volume`,
  ]

  if (report.durationMin && report.durationMin > 0) {
    lines.push(`${Math.round(report.durationMin)} min`)
  }
  if (report.calories > 0) {
    lines.push(`${report.calories} kcal`)
  }

  // PRs section
  if (report.prs.length > 0) {
    lines.push('', '🏆 Personal Records:')
    report.prs.forEach(pr => {
      const weight = pr.setDetails.weightKg != null 
        ? ` x ${Number(kgToDisplay(pr.setDetails.weightKg, report.units).toFixed(1))} ${report.units}` 
        : ''
      const reps = pr.setDetails.reps != null ? `${pr.setDetails.reps} reps` : '-'
      lines.push(`  ${pr.exerciseName}: ${reps}${weight} (est 1RM: ${formatWeight(pr.value, report.units, 1)})`)
    })
  }

  // Muscle target progress section
  lines.push('', '🎯 Weekly Muscle Targets:')
  lines.push(`  Overall: ${report.muscleTargetProgress.overallPct}% complete`)
  lines.push(`  Goals hit: ${report.muscleTargetProgress.goalsHit}/${report.muscleTargetProgress.totalMuscles} muscles`)
  
  const behindMuscles = report.muscleTargetProgress.muscles.filter(m => m.status === 'behind')
  if (behindMuscles.length > 0) {
    lines.push('  Behind: ' + behindMuscles.map(m => m.muscleName).join(', '))
  }

  // Recovery impact section
  lines.push('', '💪 Recovery Impact:')
  lines.push(`  Overall recovery: ${report.recoveryImpact.overallRecovery}%`)
  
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
      const slot = set.isWarmup ? `W${index + 1}` : `${index + 1}`
      const reps = set.reps == null ? '-' : `${set.reps} reps`
      const partialReps = set.partialReps != null ? ` +${set.partialReps} partial` : ''
      const weight = set.weightKg != null && set.weightKg > 0
        ? ` x ${Number(kgToDisplay(set.weightKg, report.units).toFixed(1))} ${report.units}`
        : ''
      const multiplier = set.multiplier !== 1 ? ` (x${set.multiplier})` : ''
      const typeLabel = set.setType && set.setType !== 'normal' ? ` · ${SET_TYPE_LABELS[set.setType]}` : ''
      const effort = [
        set.rir != null ? `RIR ${set.rir}` : '',
        set.hitFailure ? 'failure' : '',
      ].filter(Boolean)
      lines.push(`  ${slot}. ${reps}${partialReps}${weight}${multiplier}${typeLabel}${effort.length > 0 ? ` - ${effort.join(', ')}` : ''}`)
    })
  }

  return lines.join('\n')
}
