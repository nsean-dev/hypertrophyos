// Shared domain types for the workout app (P1).
// Mirrors the entities in Data-Model.md (the P1 subset).

export type Region = 'push' | 'pull' | 'legs' | 'core'

/** One of the 14 canonical muscle groups. */
export interface MuscleGroup {
  id: number
  name: string
  region: Region
  displayOrder: number
}

export type MuscleRole = 'primary' | 'secondary'

/** Weighted, canonical muscle link for an exercise (primary 1.0 / secondary 0.5). */
export interface ExerciseMuscle {
  muscleGroupId: number
  role: MuscleRole
  weight: number
}

/** A library exercise, normalized from exercises.json. */
export interface Exercise {
  id: string
  name: string
  force: string | null
  level: 'beginner' | 'intermediate' | 'expert'
  mechanic: 'compound' | 'isolation' | null
  equipment: string | null
  category: string
  instructions: string[]
  images: string[]
  muscles: ExerciseMuscle[]
  isCustom: boolean
  source: string
}

/** A single workout session (planned or completed). */
export interface Workout {
  id: string
  name: string
  status: 'planned' | 'in_progress' | 'completed'
  source: 'manual' | 'generated' | 'template' | 'import'
  startedAt: number | null
  completedAt: number | null
}

/** An exercise slot within a workout, in order. */
export interface WorkoutExercise {
  id: string
  workoutId: string
  exerciseId: string
  orderIndex: number
  isFocus: boolean
  supersetGroup: number | null
  targetSets: number | null
  targetReps: number | null
  targetWeightKg: number | null
  restSeconds: number | null
}

/** The atomic logged record mirrored by the portable workout CSV. */
export interface ExerciseSet {
  id: string
  workoutExerciseId: string
  setIndex: number
  reps: number | null
  weightKg: number | null
  durationS: number | null
  distanceM: number | null
  incline: number | null
  resistance: number | null
  isWarmup: boolean
  note: string | null
  multiplier: number
  loggedAt: number
}

export type TemplateSource = 'manual' | 'from_workout' | 'generated'

/**
 * A reusable workout template — a *plan*, never a *log*. Holds exercise prescriptions only (no
 * ExerciseSet rows), so the logged set stays the single source of truth. The atomic unit a future
 * structured Program (ordered templates + schedule + progression) will compose from.
 */
export interface WorkoutTemplate {
  id: string
  name: string
  notes: string | null
  source: TemplateSource
  /** Provenance back-link to the workout it was saved from (null for manual/generated origin). */
  sourceWorkoutId: string | null
  /** Forward-compat: owning Program (null = standalone saved workout). */
  programId: string | null
  /** Forward-compat: position within its Program. */
  programOrderIndex: number | null
  createdAt: number
  updatedAt: number
}

/** An exercise slot within a template, in order. Mirrors WorkoutExercise's prescription fields. */
export interface TemplateExercise {
  id: string
  templateId: string
  exerciseId: string
  orderIndex: number
  isFocus: boolean
  supersetGroup: number | null
  targetSets: number | null
  targetReps: number | null
  targetWeightKg: number | null
  restSeconds: number | null
}

export type Units = 'kg' | 'lb'

/** Singleton app settings. */
export interface Settings {
  id: 'singleton'
  units: Units
  defaultRestSeconds: number
  bodyweightKg: number
  onboardingCompletedAt: number | null
}

/** Local body-composition snapshot for weight, body fat, and measurements. */
export interface BodyMetric {
  id: string
  loggedAt: number
  bodyweightKg: number | null
  bodyFatPct: number | null
  chestCm: number | null
  waistCm: number | null
  hipsCm: number | null
  armCm: number | null
  thighCm: number | null
  note: string | null
}

export type Experience = 'beginner' | 'intermediate' | 'advanced'

/**
 * Recovery model output for one muscle group (derived from logged sets; not
 * persisted — recomputed on demand). Drives the Body-tab map and the generator.
 */
export interface MuscleRecoveryState {
  muscleGroupId: number
  fatigue: number // 0..1 ratio of capacity
  recoveredPct: number // 0..100 (100 = fresh, 0 = fully fatigued)
  lastTrainedAt: number | null
}

export type TrainingSplit = 'full_body' | 'upper_lower' | 'push_pull_legs'
export type Goal = 'build_muscle' | 'strength' | 'endurance' | 'general'
export type Variability = 'consistent' | 'balanced' | 'varied'

/** Singleton plan configuration — the "My Plan" screen; drives the generator. */
export interface PlanConfig {
  id: 'singleton'
  workoutsPerWeek: number
  sessionDurationMin: number
  experience: Experience
  trainingSplit: TrainingSplit
  goal: Goal
  exerciseVariability: Variability
  focusExercisesEnabled: boolean
  warmupSetsEnabled: boolean
  circuitsSupersetsEnabled: boolean
  timedIntervalsEnabled: boolean
  cardioEnabled: boolean
  stretchingEnabled: boolean
  /** Available equipment labels (from the dataset's equipment set). */
  equipment: string[]
  bodyweightOnly: boolean
}
