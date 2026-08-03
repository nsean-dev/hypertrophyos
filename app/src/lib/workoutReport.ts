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
