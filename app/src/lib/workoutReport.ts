import { formatWeight, kgToDisplay } from './units'
import { effectiveSetType, SET_TYPE_LABELS } from './setType'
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

function setLabel(set: WorkoutReportSet, index: number, units: Units): string {
  const slot = set.isWarmup ? `W${index + 1}` : `${index + 1}`
  const reps = set.reps == null ? '-' : `${set.reps} reps`
  const partialReps = set.partialReps != null ? ` +${set.partialReps} partial` : ''
  const weight =
    set.weightKg != null && set.weightKg > 0
      ? ` x ${Number(kgToDisplay(set.weightKg, units).toFixed(1))} ${units}`
      : ''
  const multiplier = set.multiplier !== 1 ? ` (x${set.multiplier})` : ''
  const setType = effectiveSetType({
    setType: set.setType,
    isWarmup: set.isWarmup,
    durationS: set.durationS ?? null,
  })
  const typeLabel = setType !== 'normal' ? ` · ${SET_TYPE_LABELS[setType]}` : ''
  const effort = [
    set.rir != null ? `RIR ${set.rir}` : '',
    set.hitFailure ? 'failure' : '',
  ].filter(Boolean)
  return `${slot}. ${reps}${partialReps}${weight}${multiplier}${typeLabel}${effort.length > 0 ? ` - ${effort.join(', ')}` : ''}`
}

export function buildWorkoutReport(input: WorkoutReportInput): string {
  const lines = [
    input.workoutName,
    input.completedLabel,
    `${input.exercises.length} exercises - ${formatWeight(input.volumeKg, input.units, 0)} volume`,
  ]

  if (input.durationMin != null && input.durationMin > 0) {
    lines.push(`${Math.round(input.durationMin)} min`)
  }
  if (input.calories > 0) {
    lines.push(`${input.calories} kcal`)
  }

  for (const exercise of input.exercises) {
    lines.push('', exercise.name)
    exercise.sets.forEach((set, index) => lines.push(setLabel(set, index, input.units)))
  }

  return lines.join('\n')
}

function positiveWhole(value: number | null | undefined): number | null {
  return value != null && Number.isFinite(value) && value > 0 ? Math.round(value) : null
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

    if (exercise.targetWeightKg != null && exercise.targetWeightKg > 0) {
      parts.push(`@ ${formatWeight(exercise.targetWeightKg, units, 1)}`)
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
    `${input.exercises.length} exercises - planned prescriptions`,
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
