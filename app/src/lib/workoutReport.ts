import { formatWeight, kgToDisplay } from './units'
import { plural } from './plural'
import { inferSetType, parseSetType, SET_TYPE_LABELS } from './setType'
import type { SetType, Units } from '../types'

export interface WorkoutReportSet {
  reps: number | null
  weightKg: number | null
  isWarmup: boolean
  multiplier: number
  partialReps?: number | null
  durationS?: number | null
  setType?: SetType | null
  rir?: number | null
  hitFailure?: boolean | null
}

export interface WorkoutReportExercise {
  name: string
  sets: WorkoutReportSet[]
}

export interface WorkoutReportInput {
  workoutName: string
  completedLabel: string
  /** Slots with at least one logged non-warm-up row; detail may still include partial/empty slots. */
  completedExerciseCount?: number
  durationMin?: number
  volumeKg: number
  calories: number
  units: Units
  exercises: WorkoutReportExercise[]
}

export interface PlannedWorkoutReportExercise {
  name: string
  targetSets: number | null
  targetReps: number | null
  minReps?: number | null
  maxReps?: number | null
  targetWeightKg: number | null
  targetDurationS?: number | null
  roundDurationsS?: number[] | null
  restSeconds: number | null
  targetRir?: number | null
  setType?: SetType | null
  tempoNotes?: string | null
  isFocus?: boolean
}

export interface PlannedWorkoutReportInput {
  workoutName: string
  statusLabel: string
  units: Units
  exercises: PlannedWorkoutReportExercise[]
}

function positiveFinite(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null
}

function positiveWhole(value: number | null | undefined): number | null {
  const finite = positiveFinite(value)
  if (finite == null) return null
  const rounded = Math.round(finite)
  return rounded > 0 ? rounded : null
}

function nonNegativeFinite(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null
}

function boundedExerciseCount(value: number | null | undefined, detailCount: number): number {
  const finite = nonNegativeFinite(value)
  return finite == null ? detailCount : Math.min(detailCount, Math.round(finite))
}

function reportSetType(set: WorkoutReportSet): SetType {
  return parseSetType(set.setType) ?? inferSetType({
    isWarmup: set.isWarmup === true,
    durationS: nonNegativeFinite(set.durationS) ?? null,
  })
}

function setLabel(set: WorkoutReportSet, index: number, units: Units): string {
  const setType = reportSetType(set)
  const slot = set.isWarmup || setType === 'warmup' ? `W${index + 1}` : `${index + 1}`
  const repCount = positiveWhole(set.reps)
  const reps = repCount == null ? '-' : `${repCount} reps`
  const partialCount = positiveWhole(set.partialReps)
  const partialReps = partialCount == null ? '' : ` +${partialCount} partial`
  const weightKg = positiveFinite(set.weightKg)
  const weight =
    weightKg != null
      ? ` x ${Number(kgToDisplay(weightKg, units).toFixed(1))} ${units}`
      : ''
  const multiplierValue = positiveFinite(set.multiplier) ?? 1
  const multiplier = multiplierValue !== 1 ? ` (x${multiplierValue})` : ''
  const typeLabel = setType !== 'normal' ? ` · ${SET_TYPE_LABELS[setType]}` : ''
  const rir = nonNegativeFinite(set.rir)
  const effort = [
    rir != null ? `RIR ${Math.round(rir)}` : '',
    set.hitFailure === true ? 'failure' : '',
  ].filter(Boolean)
  return `${slot}. ${reps}${partialReps}${weight}${multiplier}${typeLabel}${effort.length > 0 ? ` - ${effort.join(', ')}` : ''}`
}

export function buildWorkoutReport(input: WorkoutReportInput): string {
  const volumeKg = nonNegativeFinite(input.volumeKg) ?? 0
  const exerciseCount = boundedExerciseCount(input.completedExerciseCount, input.exercises.length)
  const lines = [
    input.workoutName,
    input.completedLabel,
    `${plural(exerciseCount, 'exercise')} - ${formatWeight(volumeKg, input.units, 0)} volume`,
  ]

  const durationMin = positiveWhole(input.durationMin)
  if (durationMin != null) {
    lines.push(`${durationMin} min`)
  }
  const calories = positiveWhole(input.calories)
  if (calories != null) {
    lines.push(`${calories} kcal`)
  }

  for (const exercise of input.exercises) {
    lines.push('', exercise.name)
    exercise.sets.forEach((set, index) => lines.push(setLabel(set, index, input.units)))
  }

  return lines.join('\n')
}

function plannedPrescriptionLabel(
  exercise: PlannedWorkoutReportExercise,
  units: Units,
): string {
  const parts: string[] = []
  if (exercise.isFocus) parts.push('Focus')

  const roundDurations = (exercise.roundDurationsS ?? [])
    .filter((duration) => Number.isFinite(duration) && duration > 0)
    .map((duration) => Math.round(duration))
  const targetDuration = positiveWhole(exercise.targetDurationS)
  if (roundDurations.length > 0) {
    parts.push(`${roundDurations.length} timed rounds (${roundDurations.map((duration) => `${duration}s`).join(' / ')})`)
  } else if (targetDuration != null) {
    const rounds = positiveWhole(exercise.targetSets)
    parts.push(rounds == null ? `${targetDuration}s timed` : `${rounds} timed ${rounds === 1 ? 'round' : 'rounds'} · ${targetDuration}s each`)
  } else {
    const sets = positiveWhole(exercise.targetSets)
    parts.push(sets == null ? 'Open sets' : `${sets} ${sets === 1 ? 'set' : 'sets'}`)

    const minReps = positiveWhole(exercise.minReps)
    const maxReps = positiveWhole(exercise.maxReps)
    const targetReps = positiveWhole(exercise.targetReps)
    if (minReps != null && maxReps != null && minReps <= maxReps) {
      const range = minReps === maxReps ? `${minReps}` : `${minReps}-${maxReps}`
      const target = targetReps != null && targetReps !== minReps && targetReps !== maxReps
        ? ` (target ${targetReps})`
        : ''
      parts.push(`${range} reps${target}`)
    } else if (targetReps != null) {
      parts.push(`${targetReps} reps`)
    } else {
      parts.push('reps open')
    }

    const targetWeightKg = positiveFinite(exercise.targetWeightKg)
    if (targetWeightKg != null) {
      parts.push(`@ ${formatWeight(targetWeightKg, units, 1)}`)
    }
  }

  if (exercise.restSeconds != null && Number.isFinite(exercise.restSeconds) && exercise.restSeconds >= 0) {
    parts.push(`rest ${Math.round(exercise.restSeconds)}s`)
  }
  if (exercise.targetRir != null && Number.isFinite(exercise.targetRir) && exercise.targetRir >= 0) {
    parts.push(`target RIR ${Math.round(exercise.targetRir)}`)
  }
  if (exercise.setType != null && exercise.setType !== 'normal') {
    parts.push(SET_TYPE_LABELS[exercise.setType])
  }
  const tempoNotes = exercise.tempoNotes?.trim()
  if (tempoNotes) parts.push(`tempo ${tempoNotes}`)
  return parts.join(' · ') || 'No prescription'
}

/** Build a prescription-only summary for planned or in-progress sessions. */
export function buildPlannedWorkoutReport(input: PlannedWorkoutReportInput): string {
  const lines = [
    input.workoutName,
    input.statusLabel,
    `${plural(input.exercises.length, 'exercise')} - planned prescriptions`,
  ]
  if (input.exercises.length === 0) lines.push('', 'No exercises planned.')
  for (const [index, exercise] of input.exercises.entries()) {
    lines.push('', `${index + 1}. ${exercise.name}`, plannedPrescriptionLabel(exercise, input.units))
  }
  return lines.join('\n')
}

// Re-export enhanced workout report functionality
export { buildEnhancedWorkoutReport, enhancedReportToText } from './enhancedWorkoutReport'
export type {
  EnhancedWorkoutReport,
  PRSection,
  MuscleTargetProgressSection,
  RecoveryImpactSection,
  NextSessionHint,
  ExerciseSummary,
} from './enhancedWorkoutReport'
